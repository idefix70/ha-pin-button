"""PIN Gate integration."""
from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import time
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN, PLATFORMS

_LOGGER = logging.getLogger(__name__)
_HASH_NAME = "sha256"
_ITERATIONS = 310_000
_LOCKOUT_SECONDS = 60
_MAX_FAILURES = 5
_FAILURES: dict[str, tuple[int, float]] = {}

EXECUTE_SCHEMA = vol.Schema(
    {
        vol.Required("pin"): vol.All(cv.string, vol.Length(min=4, max=8)),
        vol.Required("domain"): cv.string,
        vol.Required("service"): cv.string,
        vol.Optional("service_data", default={}): dict,
    }
)


def _entry_key(hass: HomeAssistant) -> str:
    entries = hass.config_entries.async_entries(DOMAIN)
    return entries[0].entry_id if entries else ""


def _verify_pin(pin: str, salt_hex: str, expected_hex: str) -> bool:
    try:
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(expected_hex)
    except ValueError:
        return False
    actual = hashlib.pbkdf2_hmac(_HASH_NAME, pin.encode(), salt, _ITERATIONS)
    return hmac.compare_digest(actual, expected)


async def async_setup(hass: HomeAssistant, config: dict[str, Any]) -> bool:
    """Set up PIN Gate."""
    return True


async def async_setup_entry(hass: HomeAssistant, entry) -> bool:
    """Set up a configured PIN Gate entry."""
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = entry.data

    card_path = Path(__file__).parent / "www" / "pin-gate-card.js"
    url_path = f"/{DOMAIN}/pin-gate-card.js"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(url_path, str(card_path), cache_headers=True)]
    )
    add_extra_js_url(hass, url_path)

    async def async_execute(call: ServiceCall) -> None:
        """Verify the PIN and call the requested service."""
        data = hass.data[DOMAIN].get(_entry_key(hass), {})
        user_key = call.context.user_id or "unauthenticated"
        failures, locked_until = _FAILURES.get(user_key, (0, 0.0))
        now = time.monotonic()

        if now < locked_until:
            raise vol.Invalid("PIN entry is temporarily locked. Try again later.")

        pin = str(call.data["pin"])
        if not _verify_pin(pin, data.get("pin_salt", ""), data.get("pin_hash", "")):
            failures += 1
            if failures >= _MAX_FAILURES:
                _FAILURES[user_key] = (0, now + _LOCKOUT_SECONDS)
            else:
                _FAILURES[user_key] = (failures, 0.0)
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
        if not hass.config_entries.async_entries(DOMAIN):
            hass.services.async_remove(DOMAIN, "execute")
        return True
    return False


async def async_reload_entry(hass: HomeAssistant, entry) -> None:
    """Reload the integration entry."""
    await hass.config_entries.async_reload(entry.entry_id)
