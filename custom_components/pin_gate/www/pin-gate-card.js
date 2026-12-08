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
    };
  }

  setConfig(config) {
    if (!config.service || !config.service.includes(".")) {
      throw new Error("PIN Gate: configure service as domain.service");
    }
    this.config = {
      name: "PIN Gate",
      icon: "mdi:lock",
      service_data: {},
      ...config,
    };
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  getCardSize() {
    return 1;
  }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { padding: 12px 16px; cursor: pointer; }
        .tile { display:flex; align-items:center; gap:12px; min-height:48px; }
        .tile ha-icon { --mdc-icon-size: 24px; color:var(--state-icon-color, var(--primary-text-color)); }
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
          <ha-icon></ha-icon><div class="name"></div>
        </div>
      </ha-card>
    `;
    this.shadowRoot.querySelector("ha-icon").setAttribute("icon", this.config.icon);
    this.shadowRoot.querySelector(".name").textContent = this.config.name;
    const tile = this.shadowRoot.querySelector(".tile");
    tile.addEventListener("click", () => this._openDialog());
    tile.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this._openDialog();
      }
    });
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

class PinGateCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = {
      name: "PIN Gate",
      icon: "mdi:lock",
      service: "",
      service_data: {},
      ...config,
    };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this._render();
    }
    this._syncFields();
  }

  set hass(hass) {
    this._hass = hass;
  }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        .field { display:block; margin:0 0 14px; }
        label { display:block; margin:0 0 6px; color:var(--primary-text-color); font-size:14px; }
        input, textarea { box-sizing:border-box; width:100%; padding:10px 12px;
          border:1px solid var(--outline-color, var(--divider-color)); border-radius:8px;
          background:var(--card-background-color); color:var(--primary-text-color);
          font:inherit; font-size:14px; }
        textarea { min-height:110px; resize:vertical; font-family:monospace; }
        .hint { color:var(--secondary-text-color); font-size:12px; margin-top:5px; }
        .error { color:var(--error-color); font-size:12px; min-height:16px; }
      </style>
      <div class="field"><label for="name">Name auf der Kachel</label><input id="name" type="text"></div>
      <div class="field"><label for="icon">Icon (z. B. mdi:door-open)</label><input id="icon" type="text"></div>
      <div class="field"><label for="service">Home-Assistant-Dienst (domain.service)</label><input id="service" type="text" placeholder="lock.unlock"></div>
      <div class="field">
        <label for="service_data">Dienst-Daten (JSON)</label>
        <textarea id="service_data" spellcheck="false" placeholder='{"entity_id":"lock.front_door"}'></textarea>
        <div class="hint">Zum Beispiel entity_id oder weitere Daten für den gewählten Dienst.</div>
        <div class="error" id="error"></div>
      </div>
    `;
    for (const id of ["name", "icon", "service", "service_data"]) {
      this.shadowRoot.getElementById(id).addEventListener("input", () => this._valueChanged());
    }
  }

  _syncFields() {
    if (!this.shadowRoot) return;
    this.shadowRoot.getElementById("name").value = this._config.name || "";
    this.shadowRoot.getElementById("icon").value = this._config.icon || "";
    this.shadowRoot.getElementById("service").value = this._config.service || "";
    this.shadowRoot.getElementById("service_data").value =
      JSON.stringify(this._config.service_data || {}, null, 2);
  }

  _valueChanged() {
    const get = (id) => this.shadowRoot.getElementById(id).value;
    let serviceData;
    try {
      serviceData = JSON.parse(get("service_data") || "{}");
      if (!serviceData || Array.isArray(serviceData) || typeof serviceData !== "object") {
        throw new Error("Dienst-Daten müssen ein JSON-Objekt sein.");
      }
    } catch (err) {
      this.shadowRoot.getElementById("error").textContent = "Ungültiges JSON in den Dienst-Daten.";
      return;
    }
    this.shadowRoot.getElementById("error").textContent = "";
    const config = {
      ...this._config,
      name: get("name").trim() || "PIN Gate",
      icon: get("icon").trim() || "mdi:lock",
      service: get("service").trim(),
      service_data: serviceData,
    };
    this._config = config;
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
