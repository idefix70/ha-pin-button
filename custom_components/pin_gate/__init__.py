"""PIN Gate integration."""
from __future__ import annotations

import hashlib
import hmac
import time
from pathlib import Path
import voluptuous as vol

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.components import websocket_api
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN, PLATFORMS, VERSION

_ITERATIONS = 310_000
_LOCKOUT_SECONDS = 60
_MAX_FAILURES = 5
_FAILURES: dict[str, tuple[int, float]] = {}

EXECUTE_SCHEMA = vol.Schema(
    {
        vol.Required("pin"): vol.All(cv.string, vol.Length(min=4, max=8)),
        vol.Required("domain"): vol.All(cv.string, vol.Length(min=1)),
        vol.Required("service"): vol.All(cv.string, vol.Length(min=1)),
        vol.Optional("service_data", default={}): dict,
    }
)


def _verify_pin(pin: str, salt_hex: str, expected_hex: str) -> bool:
    """Compare a candidate PIN with the stored PBKDF2 hash."""
    try:
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(expected_hex)
    except (TypeError, ValueError):
        return False
    actual = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, _ITERATIONS)
    return hmac.compare_digest(actual, expected)


@websocket_api.websocket_command(
    {vol.Required("type"): "pin_gate/frontend_version"}
)
@callback
def websocket_get_frontend_version(hass, connection, msg):
    """Return the installed PIN Gate frontend version."""
    connection.send_result(msg["id"], {"version": VERSION})


async def async_setup_entry(hass: HomeAssistant, entry) -> bool:
    """Set up a configured PIN Gate entry."""

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = {**entry.data, **entry.options}

    if not hass.data[DOMAIN].get("_frontend_ws_registered"):
        websocket_api.async_register_command(hass, websocket_get_frontend_version)
        hass.data[DOMAIN]["_frontend_ws_registered"] = True

    if not hass.data[DOMAIN].get("_frontend_registered"):
        card_path = Path(__file__).parent / "www" / "pin-gate-card.js"
        url_path = f"/{DOMAIN}/pin-gate-card.js"
        await hass.http.async_register_static_paths(
            [StaticPathConfig(url_path, str(card_path), cache_headers=True)]
        )
        # Version the resource URL so browsers do not reuse a cached card after an update.
        add_extra_js_url(hass, f"{url_path}?v={VERSION}")
        hass.data[DOMAIN]["_frontend_registered"] = True

    async def async_execute(call: ServiceCall) -> None:
        """Verify the PIN and call the requested service."""
        entry_data = next(
            (value for key, value in hass.data[DOMAIN].items() if not key.startswith("_")),
            {},
        )
        user_key = call.context.user_id or "unauthenticated"
        failures, locked_until = _FAILURES.get(user_key, (0, 0.0))
        now = time.monotonic()

        if now < locked_until:
            raise vol.Invalid("PIN entry is temporarily locked. Try again later.")

        pin = call.data["pin"]
        if not _verify_pin(pin, entry_data.get("pin_salt", ""), entry_data.get("pin_hash", "")):
            failures += 1
            _FAILURES[user_key] = (
                (0, now + _LOCKOUT_SECONDS) if failures >= _MAX_FAILURES else (failures, 0.0)
            )
            raise vol.Invalid("Incorrect PIN.")

        _FAILURES.pop(user_key, None)
        target_domain = call.data["domain"]
        target_service = call.data["service"]
        if target_domain == DOMAIN or not hass.services.has_service(target_domain, target_service):
            raise vol.Invalid("The configured target service does not exist or is not allowed.")

        await hass.services.async_call(
            target_domain,
            target_service,
            call.data.get("service_data", {}),
            blocking=True,
            context=call.context,
        )

    if not hass.services.has_service(DOMAIN, "execute"):
        hass.services.async_register(DOMAIN, "execute", async_execute, schema=EXECUTE_SCHEMA)

    entry.async_on_unload(entry.add_update_listener(async_reload_entry))
    return True


async def async_unload_entry(hass: HomeAssistant, entry) -> bool:
    """Unload a PIN Gate config entry."""
    if await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        hass.data.get(DOMAIN, {}).pop(entry.entry_id, None)
        if not any(not key.startswith("_") for key in hass.data.get(DOMAIN, {})):
            hass.services.async_remove(DOMAIN, "execute")
        return True
    return False


async def async_reload_entry(hass: HomeAssistant, entry) -> None:
    """Reload the integration entry."""
    await hass.config_entries.async_reload(entry.entry_id)
