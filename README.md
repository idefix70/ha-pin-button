# PIN Gate

A Home Assistant custom integration and Lovelace tile card. Tapping the card opens a numeric PIN dialog. The integration verifies the PIN on the Home Assistant server and, only after successful verification, calls the configured Home Assistant service.

## Features

- Numeric PIN dialog opened directly from a dashboard tile.
- PIN verification on the Home Assistant server; only a PBKDF2-HMAC-SHA256 hash and salt are stored.
- Configurable target service and service data per card.
- Failed-attempt throttling and temporary lockout.
- Lovelace JavaScript module is served and registered by the integration; no separate `/local/` resource setup is required.
- Configurable icon color mode: use the Home Assistant theme color, one fixed color, or separate colors for the entity's `on` and non-`on` states. The visual editor shows only the color fields required by the selected mode.
- Configurable icon position: left of the label, above it, or right of it.
- The card checks its loaded frontend version against the installed integration and displays a reload notification with a **Jetzt neu laden** action when they differ.

## Installation with HACS

1. In HACS, open **Integrations**.
2. Open the menu and choose **Custom repositories**.
3. Add `https://github.com/idefix70/ha-pin-button` with category **Integration**.
4. Install **PIN Gate** and restart Home Assistant.
5. In **Settings → Devices & services**, choose **Add integration** and search for **PIN Gate**.
6. Set a numeric PIN (4–8 digits).

On Home Assistant versions with the built-in Marketplace, add the public GitHub repository as a custom integration repository if it is not listed automatically.

## Lovelace card

The card includes a visual editor in the Home Assistant dashboard UI. When adding a **PIN Gate** card, choose the visual editor to configure the tile name, icon and position, icon color mode (theme, fixed, or state-dependent), the applicable color fields, target service (`domain.service`), and service data as JSON. YAML mode remains available.

For YAML mode, add a manual card to a dashboard:

```yaml
type: custom:pin-gate-card
name: Garage öffnen
icon: mdi:garage
service: cover.open_cover
service_data:
  entity_id: cover.garage
```

Another example:

```yaml
type: custom:pin-gate-card
name: Alarm deaktivieren
icon: mdi:shield-off
service: alarm_control_panel.alarm_disarm
service_data:
  entity_id: alarm_control_panel.home
```

In a Sections dashboard, the card also supports the standard `grid_options` sizing. For example:

```yaml
type: custom:pin-gate-card
name: Garage öffnen
icon: mdi:garage
service: cover.open_cover
service_data:
  entity_id: cover.garage
grid_options:
  rows: 2
```

You can also use fractional row values such as `1.5` where supported by your Home Assistant dashboard version.

The service is called only after the server confirms the PIN. The card does not store the PIN.

## Security notes

- Choose a PIN that is not used elsewhere.
- The PIN is transmitted to Home Assistant when submitted, as required for server-side verification. Use Home Assistant over HTTPS when accessing it remotely.
- The integration stores a salted PBKDF2-HMAC-SHA256 hash, not the clear-text PIN.
- Five consecutive failed attempts trigger a 60-second lockout per Home Assistant user (or per unauthenticated context).
- Dashboard card configuration determines which service can be called after successful verification. Treat dashboard editing permissions as security-sensitive.
- This is an initial community project. Review and test it in a non-critical environment before using it to control security- or safety-critical equipment.

## Development

The integration lives in `custom_components/pin_gate`. The frontend module is included in that integration and served through Home Assistant's HTTP static-path support.

Contributions and issue reports are welcome.
