"""Config flow for PIN Gate."""
from __future__ import annotations

import hashlib
import secrets

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.const import CONF_PIN
from homeassistant.core import callback

from .const import DOMAIN

_ITERATIONS = 310_000


class PinGateConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle a config flow for PIN Gate."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        """Set up the PIN."""
        errors = {}
        if user_input is not None:
            pin = user_input[CONF_PIN]
            if not pin.isdigit() or not 4 <= len(pin) <= 8:
                errors["base"] = "invalid_pin"
            elif pin != user_input["confirm_pin"]:
                errors["base"] = "pin_mismatch"
            else:
                await self.async_set_unique_id(DOMAIN)
                self._abort_if_unique_id_configured()
                salt = secrets.token_bytes(16)
                pin_hash = hashlib.pbkdf2_hmac(
                    "sha256", pin.encode(), salt, _ITERATIONS
                ).hex()
                return self.async_create_entry(
                    title="PIN Gate",
                    data={"pin_salt": salt.hex(), "pin_hash": pin_hash},
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_PIN): str,
                vol.Required("confirm_pin"): str,
            }
        )
        return self.async_show_form(
            step_id="user", data_schema=schema, errors=errors
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return PinGateOptionsFlow()


class PinGateOptionsFlow(config_entries.OptionsFlow):
    """Allow changing the PIN."""

    async def async_step_init(self, user_input=None):
        errors = {}
        if user_input is not None:
            pin = user_input[CONF_PIN]
            if not pin.isdigit() or not 4 <= len(pin) <= 8:
                errors["base"] = "invalid_pin"
            elif pin != user_input["confirm_pin"]:
                errors["base"] = "pin_mismatch"
            else:
                salt = secrets.token_bytes(16)
                pin_hash = hashlib.pbkdf2_hmac(
                    "sha256", pin.encode(), salt, _ITERATIONS
                ).hex()
                return self.async_create_entry(
                    title="", data={"pin_salt": salt.hex(), "pin_hash": pin_hash}
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_PIN): str,
                vol.Required("confirm_pin"): str,
            }
        )
        return self.async_show_form(
            step_id="init", data_schema=schema, errors=errors
        )
