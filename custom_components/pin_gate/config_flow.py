"""Config flow for PIN Gate."""
from __future__ import annotations

import hashlib
import secrets

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback

from .const import DOMAIN

_ITERATIONS = 310_000


def _hashed_pin(pin: str) -> dict[str, str]:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, _ITERATIONS)
    return {"pin_salt": salt.hex(), "pin_hash": digest.hex()}


def _pin_schema():
    return vol.Schema(
        {
            vol.Required("pin"): str,
            vol.Required("confirm_pin"): str,
        }
    )


def _validate_pin(user_input):
    pin = user_input["pin"]
    if not pin.isascii() or not pin.isdigit() or not 4 <= len(pin) <= 8:
        return "invalid_pin"
    if pin != user_input["confirm_pin"]:
        return "pin_mismatch"
    return None


class PinGateConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle a config flow for PIN Gate."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        """Set up the PIN."""
        errors = {}
        if user_input is not None:
            error = _validate_pin(user_input)
            if error:
                errors["base"] = error
            else:
                await self.async_set_unique_id(DOMAIN)
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title="PIN Gate", data=_hashed_pin(user_input["pin"])
                )

        return self.async_show_form(
            step_id="user", data_schema=_pin_schema(), errors=errors
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return PinGateOptionsFlow(config_entry)


class PinGateOptionsFlow(config_entries.OptionsFlow):
    """Allow changing the PIN."""

    def __init__(self, config_entry):
        self.config_entry = config_entry

    async def async_step_init(self, user_input=None):
        """Update the stored PIN hash."""
        errors = {}
        if user_input is not None:
            error = _validate_pin(user_input)
            if error:
                errors["base"] = error
            else:
                return self.async_create_entry(
                    title="", data=_hashed_pin(user_input["pin"])
                )

        return self.async_show_form(
            step_id="init", data_schema=_pin_schema(), errors=errors
        )
