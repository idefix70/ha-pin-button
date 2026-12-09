const PIN_GATE_FRONTEND_VERSION = "0.4.4";

class PinGateCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("pin-gate-card-editor");
  }

  static getStubConfig() {
    return {
      name: "PIN Gate",
      icon: "mdi:lock",
      service: "lock.unlock",
      service_data: {},
      show_name: true,
      show_icon: true,
      icon_position: "left",
      icon_color_mode: "theme",
      icon_color: null,
      icon_color_on: null,
      icon_color_off: null,
    };
  }

  setConfig(config) {
    // An empty service is allowed while the visual editor is being configured.
    this.config = {
      name: "PIN Gate",
      icon: "mdi:lock",
      show_name: true,
      show_icon: true,
      icon_position: "left",
      icon_color_mode: "theme",
      icon_color: null,
      icon_color_on: null,
      icon_color_off: null,
      service_data: {},
      ...config,
    };
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._checkForFrontendUpdate();
    this._applyIconPresentation();
  }

  async _checkForFrontendUpdate() {
    if (!this._hass?.callWS || this._updateToastShown) return;
    const now = Date.now();
    if (now - (this._lastVersionCheck || 0) < 60000) return;
    this._lastVersionCheck = now;
    try {
      const result = await this._hass.callWS({
        type: "pin_gate/frontend_version",
      });
      if (
        result?.version &&
        result.version !== PIN_GATE_FRONTEND_VERSION &&
        !this._updateToastShown
      ) {
        this._updateToastShown = true;
        this.dispatchEvent(new CustomEvent("hass-notification", {
          detail: {
            id: "pin-gate-frontend-update",
            message: "PIN Gate wurde aktualisiert. Bitte das Dashboard neu laden.",
            duration: -1,
            dismissable: true,
            action: {
              text: "Jetzt neu laden",
              action: () => window.location.reload(),
            },
          },
          bubbles: true,
          composed: true,
        }));
      }
    } catch (_err) {
      // The version check is best-effort; retry on a later Home Assistant update.
    }
  }

  getCardSize() {
    return 1;
  }

  // Default size for the Sections view; explicit grid_options in the
  // dashboard configuration can override this value.
  getGridOptions() {
    return {
      rows: 1,
      min_rows: 1,
    };
  }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display:block; height:100%; }
        ha-card { box-sizing:border-box; height:100%; padding:8px 16px; cursor:pointer; }
        .tile { display:flex; flex-direction:row; align-items:center; gap:12px; height:100%; min-height:40px; box-sizing:border-box; }
        .tile.position-right { flex-direction:row-reverse; }
        .tile.position-top { flex-direction:column; justify-content:center; gap:6px; }
        .tile.position-top .name { text-align:center; }
        .tile ha-icon { --mdc-icon-size: 24px; color:var(--state-icon-color, var(--primary-text-color)); flex:0 0 auto; }
        .name {
          font-size: 14px !important;
          line-height: 1.35;
          font-weight: 500;
          color: var(--primary-text-color);
        }
        .overlay { position:fixed; inset:0; z-index:9999; background:rgba(0,0,0,.55);
          display:flex; align-items:center; justify-content:center; padding:16px; }
        .dialog { box-sizing:border-box; width:min(340px,100%); padding:22px; border-radius:18px;
          background:var(--card-background-color, var(--ha-card-background, white));
          color:var(--primary-text-color); box-shadow:0 12px 40px rgba(0,0,0,.3); }
        .dialog h2 { margin:0 0 16px; font-size:20px; }
        .display { min-height:42px; margin-bottom:16px; text-align:center; letter-spacing:8px;
          font-size:25px; border-bottom:1px solid var(--divider-color); padding:8px; }
        .keys { display:grid; grid-template-columns:repeat(3,1fr); gap:9px; }
        .keys button, .actions button { border:0; border-radius:12px; min-height:48px;
          background:var(--secondary-background-color); color:var(--primary-text-color);
          font-size:19px; cursor:pointer; }
        .actions { display:flex; gap:9px; margin-top:14px; }
        .actions button { flex:1; font-size:24px; font-weight:600; }
        .error { min-height:20px; color:var(--error-color); font-size:13px; margin:8px 0; }
      </style>
      <ha-card>
        <div class="tile" role="button" tabindex="0">
          ${this.config.show_icon !== false ? '<ha-icon></ha-icon>' : ""}${this.config.show_name !== false ? '<div class="name"></div>' : ""}
        </div>
      </ha-card>
    `;
    const icon = this.shadowRoot.querySelector("ha-icon");
    if (icon) icon.setAttribute("icon", this.config.icon || "mdi:lock");
    const name = this.shadowRoot.querySelector(".name");
    if (name) name.textContent = this.config.name || "PIN Gate";
    const tile = this.shadowRoot.querySelector(".tile");
    this._applyIconPresentation();
    tile.addEventListener("click", () => this._openDialog());
    tile.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this._openDialog();
      }
    });
  }

  _getEntityState() {
    const entityId = this.config.entity || this.config.service_data?.entity_id;
    const id = Array.isArray(entityId) ? entityId[0] : entityId;
    return id ? this._hass?.states?.[id]?.state : undefined;
  }

  _formatIconColor(value) {
    if (Array.isArray(value) && value.length === 3) {
      return "rgb(" + value.map((part) => Math.max(0, Math.min(255, Number(part) || 0))).join(", ") + ")";
    }
    return typeof value === "string" ? value.trim() : "";
  }

  _applyIconPresentation() {
    if (!this.shadowRoot || !this.config) return;
    const tile = this.shadowRoot.querySelector(".tile");
    if (tile) {
      tile.classList.toggle("position-right", this.config.icon_position === "right");
      tile.classList.toggle("position-top", this.config.icon_position === "top");
    }
    const icon = this.shadowRoot.querySelector(".tile ha-icon");
    if (!icon) return;
    const mode = this.config.icon_color_mode || "theme";
    let color = "";
    if (mode === "fixed") {
      color = this._formatIconColor(this.config.icon_color);
    } else if (mode === "state") {
      color = this._getEntityState() === "on"
        ? this._formatIconColor(this.config.icon_color_on)
        : this._formatIconColor(this.config.icon_color_off);
    }
    icon.style.color = color || "var(--state-icon-color, var(--primary-text-color))";
  }

  _openDialog() {
    if (this._overlay) return;
    this._pin = "";
    this._overlay = document.createElement("div");
    this._overlay.className = "overlay";
    this._overlay.innerHTML = `
      <section class="dialog" role="dialog" aria-modal="true" aria-label="PIN eingeben">
        <h2>PIN eingeben</h2>
        <div class="display" aria-live="polite"></div>
        <div class="keys">
          <button data-key="1">1</button><button data-key="2">2</button><button data-key="3">3</button>
          <button data-key="4">4</button><button data-key="5">5</button><button data-key="6">6</button>
          <button data-key="7">7</button><button data-key="8">8</button><button data-key="9">9</button>
          <button data-key="clear">C</button><button data-key="0">0</button><button data-key="back">⌫</button>
        </div>
        <div class="error"></div>
        <div class="actions"><button data-action="cancel" aria-label="Abbrechen" title="Abbrechen">✕</button><button data-action="submit" aria-label="Bestätigen" title="Bestätigen">✓</button></div>
      </section>
    `;
    this.shadowRoot.appendChild(this._overlay);
    this._overlay.addEventListener("click", (event) => {
      if (event.target === this._overlay) this._closeDialog();
      const key = event.target.closest("[data-key]")?.dataset.key;
      if (key) this._pressKey(key);
      const action = event.target.closest("[data-action]")?.dataset.action;
      if (action === "cancel") this._closeDialog();
      if (action === "submit") this._submit();
    });
    this._updateDisplay();
    this._keydown = (event) => {
      if (!this._overlay) return;
      if (/^[0-9]$/.test(event.key)) this._pressKey(event.key);
      else if (event.key === "Backspace") this._pressKey("back");
      else if (event.key === "Escape") this._closeDialog();
      else if (event.key === "Enter") this._submit();
    };
    window.addEventListener("keydown", this._keydown);
  }

  _pressKey(key) {
    if (key === "clear") this._pin = "";
    else if (key === "back") this._pin = this._pin.slice(0, -1);
    else if (this._pin.length < 8 && /^[0-9]$/.test(key)) this._pin += key;
    this._updateDisplay();
  }

  _updateDisplay() {
    const display = this._overlay?.querySelector(".display");
    if (display) display.textContent = "●".repeat(this._pin.length);
  }

  async _submit() {
    if (!this._pin || !this._hass) return;
    const error = this._overlay.querySelector(".error");
    if (!this.config.service || !this.config.service.includes(".")) {
      error.textContent = "Bitte zuerst eine Funktion konfigurieren.";
      return;
    }
    const submit = this._overlay.querySelector('[data-action="submit"]');
    submit.disabled = true;
    error.textContent = "";
    const [domain, service] = this.config.service.split(".", 2);
    try {
      await this._hass.callService("pin_gate", "execute", {
        pin: this._pin,
        domain,
        service,
        service_data: this.config.service_data || {},
      });
      this._closeDialog();
    } catch (err) {
      error.textContent = "PIN falsch oder Aktion fehlgeschlagen.";
      this._pin = "";
      this._updateDisplay();
      submit.disabled = false;
    }
  }

  _closeDialog() {
    if (!this._overlay) return;
    window.removeEventListener("keydown", this._keydown);
    this._overlay.remove();
    this._overlay = null;
    this._pin = "";
  }
}

const PIN_GATE_ACTIONS = {
  light: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
    ["toggle", "Umschalten"],
  ],
  switch: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
    ["toggle", "Umschalten"],
  ],
  input_boolean: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
    ["toggle", "Umschalten"],
  ],
  lock: [
    ["lock", "Verriegeln"],
    ["unlock", "Entriegeln"],
    ["open", "Tür öffnen"],
  ],
  cover: [
    ["open_cover", "Öffnen"],
    ["close_cover", "Schließen"],
    ["stop_cover", "Anhalten"],
  ],
  fan: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
    ["toggle", "Umschalten"],
  ],
  climate: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
  ],
  media_player: [
    ["media_play", "Wiedergabe"],
    ["media_pause", "Pause"],
    ["media_stop", "Stopp"],
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
  ],
  vacuum: [
    ["start", "Starten"],
    ["pause", "Pausieren"],
    ["stop", "Stoppen"],
    ["return_to_base", "Zur Ladestation"],
  ],
  button: [["press", "Drücken"]],
  input_button: [["press", "Drücken"]],
  scene: [["turn_on", "Aktivieren"]],
  script: [["turn_on", "Ausführen"]],
  automation: [
    ["trigger", "Auslösen"],
    ["turn_on", "Aktivieren"],
    ["turn_off", "Deaktivieren"],
  ],
  humidifier: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
  ],
  water_heater: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
  ],
  valve: [
    ["open_valve", "Öffnen"],
    ["close_valve", "Schließen"],
    ["stop_valve", "Anhalten"],
  ],
  siren: [
    ["turn_on", "Einschalten"],
    ["turn_off", "Ausschalten"],
  ],
  lawn_mower: [
    ["mow", "Mähen starten"],
    ["pause", "Pausieren"],
    ["dock", "Zur Ladestation"],
  ],
  alarm_control_panel: [
    ["alarm_disarm", "Unscharf schalten"],
    ["alarm_arm_home", "Anwesend scharf schalten"],
    ["alarm_arm_away", "Abwesend scharf schalten"],
  ],
};

class PinGateCardEditor extends HTMLElement {
  setConfig(config) {
    const legacyEntity = Array.isArray(config.service_data?.entity_id)
      ? config.service_data.entity_id[0]
      : config.service_data?.entity_id;
    this._config = {
      name: "PIN Gate",
      icon: "mdi:lock",
      show_name: true,
      show_icon: true,
      icon_position: "left",
      icon_color: null,
      icon_color_on: null,
      icon_color_off: null,
      service: "",
      service_data: {},
      ...config,
      entity: config.entity || legacyEntity || "",
    };
    this._data = {
      entity: this._config.entity,
      action: this._config.service || "",
      name: this._config.name,
      icon: this._config.icon,
      show_name: this._config.show_name !== false,
      show_icon: this._config.show_icon !== false,
      icon_position: this._config.icon_position || "left",
      icon_color_mode: this._config.icon_color_mode || "theme",
      icon_color: this._config.icon_color || null,
      icon_color_on: this._config.icon_color_on || null,
      icon_color_off: this._config.icon_color_off || null,
    };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this._render();
    }
    this._syncForm();
  }

  set hass(hass) {
    this._hass = hass;
    this._syncForm();
  }

  _getActions(entityId) {
    if (!entityId) return [];
    const domain = entityId.split(".")[0];
    return (PIN_GATE_ACTIONS[domain] || []).map(([service, label]) => ({
      value: domain + "." + service,
      label,
    }));
  }

  _getSchema() {
    const actions = this._getActions(this._data?.entity);
    return [
      {
        name: "entity",
        required: true,
        selector: { entity: {} },
      },
      {
        name: "action",
        required: true,
        disabled: !this._data?.entity || actions.length === 0,
        selector: {
          select: {
            mode: "dropdown",
            options: actions,
          },
        },
      },
      {
        name: "name",
        selector: { text: {} },
      },
      {
        name: "icon",
        selector: { icon: {} },
      },
      {
        name: "show_name",
        selector: { boolean: {} },
      },
      {
        name: "show_icon",
        selector: { boolean: {} },
      },
      {
        name: "icon_position",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "left", label: "Links neben dem Text" },
              { value: "top", label: "Über dem Text" },
              { value: "right", label: "Rechts neben dem Text" },
            ],
          },
        },
      },
      {
        name: "icon_color_mode",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "theme", label: "Theme-Farbe" },
              { value: "fixed", label: "Feste Farbe" },
              { value: "state", label: "Zustandsabhängig (Ein/Aus)" },
            ],
          },
        },
      },
      ...(this._data?.icon_color_mode === "fixed"
        ? [{
            name: "icon_color",
            selector: { color_rgb: {} },
          }]
        : []),
      ...(this._data?.icon_color_mode === "state"
        ? [
            { name: "icon_color_on", selector: { color_rgb: {} } },
            { name: "icon_color_off", selector: { color_rgb: {} } },
          ]
        : []),
    ];
  }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        ha-form { display:block; }
      </style>
      <ha-form id="form"></ha-form>
    `;
    this._form = this.shadowRoot.getElementById("form");
    this._form.computeLabel = (schema) => ({
      entity: "Entität",
      action: "Funktion",
      name: "Beschriftung",
      icon: "Icon",
      show_name: "Beschriftung anzeigen",
      show_icon: "Icon anzeigen",
      icon_position: "Position des Icons",
      icon_color_mode: "Farbmodus",
      icon_color: "Icon-Farbe (fest)",
      icon_color_on: "Icon-Farbe bei Ein",
      icon_color_off: "Icon-Farbe bei Aus",
    })[schema.name] || schema.name;
    this._form.addEventListener("value-changed", (event) => this._valueChanged(event));
  }

  _syncForm() {
    if (!this._form || !this._data) return;
    if (this._hass) this._form.hass = this._hass;
    this._form.data = { ...this._data };
    this._form.schema = this._getSchema();
  }

  _valueChanged(event) {
    const value = event.detail.value || {};
    const previousEntity = this._data.entity;
    this._data = {
      ...this._data,
      ...value,
    };

    const actions = this._getActions(this._data.entity);
    if (this._data.entity !== previousEntity &&
        !actions.some((option) => option.value === this._data.action)) {
      this._data.action = "";
    }

    const service = this._data.action || "";
    const serviceData = { ...(this._config.service_data || {}) };
    if (this._data.entity) serviceData.entity_id = this._data.entity;
    else delete serviceData.entity_id;

    const config = {
      ...this._config,
      entity: this._data.entity || "",
      name: (this._data.name || "").trim() || "PIN Gate",
      icon: this._data.icon || "mdi:lock",
      show_name: this._data.show_name !== false,
      show_icon: this._data.show_icon !== false,
      icon_position: this._data.icon_position || "left",
      icon_color_mode: this._data.icon_color_mode || "theme",
      icon_color: this._data.icon_color || null,
      icon_color_on: this._data.icon_color_on || null,
      icon_color_off: this._data.icon_color_off || null,
      service,
      service_data: serviceData,
    };
    this._config = config;
    this._syncForm();
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config },
      bubbles: true,
      composed: true,
    }));
  }
}

if (!customElements.get("pin-gate-card")) {
  customElements.define("pin-gate-card", PinGateCard);
}
if (!customElements.get("pin-gate-card-editor")) {
  customElements.define("pin-gate-card-editor", PinGateCardEditor);
}
window.customCards = window.customCards || [];
window.customCards.push({
  type: "pin-gate-card",
  name: "PIN Gate",
  description: "PIN-geschützte Kachel zum Ausführen eines Home-Assistant-Dienstes.",
  preview: false,
});
