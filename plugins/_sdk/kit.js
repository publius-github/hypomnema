// Hypomnema plugin phone kit: the app's phone settings rows, framework-free, so a plugin
// page on the phone reads like the app's own screens. A mirror of
// src/mobile/settings/rows.tsx (and SwitchKnob in src/mobile/controls.tsx): change one,
// change the other. The look is in base.css (the .hk-* rules).
//
// A plugin loads it after sdk.js with <script src="/_sdk/kit.js"></script> and gets
// `window.hyKit`. The Android settings pattern: every setting is one full-width row (its
// name, at most one line of hint, a switch or the current value on the right) and the
// whole row is the touch target. A value is never edited in the row: a tap opens a sheet
// from the bottom with the choices, and the keyboard comes up only for a value nobody
// offered. The phone's back press closes an open sheet (hypomnema.back).
//
//   const K = hyKit;
//   list.append(K.section({ title: "Water", footer: "Taken off the target." },
//     K.numberRow({ label: "Per kg, ml", value: 30, presets: [25, 30, 35], min: 15, max: 60, onChange }),
//     K.choiceRow({ label: "BMI bands", value: "0", options: [{ value: "0", label: "Standard" }], onChange }),
//     K.switchRow({ label: "Athletic", checked: false, onChange }),
//     K.actionRow({ label: "Reset to defaults", onClick })));
//
// Put the rows in an element with class "hk-bleed" inside .page: on the phone the rows run
// edge to edge, as the app's settings do, instead of inside the page's padding.
(() => {
  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== undefined && kid !== null && kid !== false) el.append(kid);
    return el;
  };

  /** = Section: an accent caption over rows parted by hairlines, a footnote under them. */
  const section = ({ title, footer } = {}, ...rows) =>
    h("section", { class: "hk-section" },
      title ? h("h3", { class: "hk-section-title", text: title }) : null,
      h("div", { class: "hk-rows" }, ...rows),
      footer ? h("p", { class: "hk-footer", text: footer }) : null);

  /** = RowText: the name, the hint under it. */
  const rowText = (label, hint) =>
    h("span", { class: "hk-text" }, h("span", { class: "hk-label", text: label }), hint ? h("span", { class: "hk-hint", text: hint }) : null);

  /** = ValueRow: the value on the right in the accent; a tap opens its sheet. Without
   *  onClick the row only shows the value (one worked out from others). */
  const valueRow = ({ label, hint, value, onClick }) =>
    onClick
      ? h("button", { type: "button", class: "hk-row", onclick: onClick }, rowText(label, hint), h("span", { class: "hk-value", text: value }))
      : h("div", { class: "hk-row" }, rowText(label, hint), h("span", { class: "hk-value hk-value-static", text: value }));

  /** = SwitchRow (SwitchKnob): the whole row is the switch. */
  const switchRow = ({ label, hint, checked, onChange }) =>
    h("button", { type: "button", role: "switch", "aria-checked": String(!!checked), "aria-label": label, class: "hk-row", onclick: () => onChange(!checked) },
      rowText(label, hint), h("span", { class: "hk-switch", "aria-hidden": "true" }));

  /** = ActionRow: a row that opens a screen or does something, rather than holding a value. */
  const actionRow = ({ label, hint, onClick, danger, disabled, trailing = "›" }) =>
    h("button", { type: "button", class: "hk-row" + (danger ? " hk-danger" : ""), disabled: !!disabled, onclick: onClick },
      rowText(label, hint), trailing ? h("span", { class: "hk-trailing", "aria-hidden": "true", text: trailing }) : null);

  /** = Sheet: a sheet over the bottom of the page; the backdrop and the phone's back close
   *  it. `build(close)` gives its content. Returns close. */
  function sheet({ title, onClose }, build) {
    let drop = () => {};
    let open = true;
    const close = () => {
      if (!open) return;
      open = false;
      drop();
      backdrop.remove();
      if (onClose) onClose();
    };
    const box = h("div", { class: "hk-sheet", role: "dialog", "aria-modal": "true", "aria-label": title }, h("h3", { class: "hk-sheet-title", text: title }));
    const backdrop = h("div", { class: "hk-backdrop", role: "presentation", onclick: (e) => { if (e.target === backdrop) close(); } }, box);
    box.append(...[build(close)].flat().filter(Boolean));
    document.body.append(backdrop);
    if (window.hypomnema && hypomnema.back) {
      const undo = hypomnema.back.push(() => { drop = () => {}; close(); });
      drop = undo;
    }
    return close;
  }

  /** = OptionRow (Radio): one choice in a sheet. */
  const optionRow = ({ label, hint, selected, onClick }) =>
    h("button", { type: "button", role: "radio", "aria-checked": String(!!selected), class: "hk-row", onclick: onClick },
      h("span", { class: "hk-radio", "aria-hidden": "true" }), rowText(label, hint));

  /** = ChoiceRow: a value picked from a few options, [{ value, label, hint? }]. */
  function choiceRow({ label, hint, value, options, onChange }) {
    const current = options.find((o) => o.value === value);
    return valueRow({
      label, hint, value: current ? current.label : String(value),
      onClick: () => sheet({ title: label }, (close) =>
        h("div", { role: "radiogroup", "aria-label": label }, options.map((o) =>
          optionRow({ label: o.label, hint: o.hint, selected: o.value === value, onClick: () => { close(); if (o.value !== value) onChange(o.value); } })))),
    });
  }

  /** The field and Set button at the foot of a sheet, for a value typed in. */
  function inputForm({ label, initial, type = "text", inputmode, parse, onSet }) {
    const input = h("input", { class: "hk-input", type, inputmode, value: initial, "aria-label": label });
    const set = h("button", { type: "submit", class: "hk-set", text: "Set" });
    const check = () => (set.disabled = parse(input.value) === undefined);
    input.addEventListener("input", check);
    check();
    setTimeout(() => input.focus(), 0);
    return h("form", { class: "hk-form", onsubmit: (e) => { e.preventDefault(); const v = parse(input.value); if (v !== undefined) onSet(v); } }, input, set);
  }

  /** = NumberRow: a number picked from the usual values, with Custom for the rest. With no
   *  presets the sheet opens on the field. Beyond the app's: `decimals` (0 = whole
   *  numbers), and `optional` for a value that may be left unset (null; "Not set"). */
  function numberRow({ label, hint, value, presets = [], min, max, format = String, decimals = 0, optional = false, onChange }) {
    const shown = (n) => (n === null || n === undefined ? "Not set" : format(n));
    const parse = (text) => {
      const n = Number(String(text).trim().replace(",", "."));
      if (String(text).trim() === "" || !Number.isFinite(n) || n < min || n > max) return undefined;
      if (decimals === 0 && !Number.isInteger(n)) return undefined;
      return decimals === 0 ? n : Math.round(n * 10 ** decimals) / 10 ** decimals;
    };
    return valueRow({
      label, hint, value: shown(value),
      onClick: () => sheet({ title: label }, (close) => {
        const pick = (n) => { close(); if (n !== value) onChange(n); };
        const form = () => inputForm({
          label, initial: value === null || value === undefined ? "" : String(value),
          type: decimals === 0 ? "number" : "text", inputmode: decimals === 0 ? "numeric" : "decimal", parse, onSet: pick,
        });
        if (!presets.length && !optional) return [h("p", { class: "hk-footer hk-sheet-hint", text: `${format(min)} to ${format(max)}` }), form()];
        const custom = value !== null && value !== undefined && !presets.includes(value);
        const slot = h("div");
        const group = h("div", { role: "radiogroup", "aria-label": label },
          optional ? optionRow({ label: "Not set", selected: value === null || value === undefined, onClick: () => pick(null) }) : null,
          presets.map((p) => optionRow({ label: format(p), selected: p === value, onClick: () => pick(p) })),
          optionRow({
            label: "Custom", hint: custom ? format(value) : `${format(min)} to ${format(max)}`, selected: custom,
            onClick: (e) => {
              for (const b of group.querySelectorAll("[role=radio]")) b.setAttribute("aria-checked", String(b === e.currentTarget));
              slot.replaceChildren(form());
            },
          }));
        if (!presets.length) slot.append(form());
        return [group, slot];
      }),
    });
  }

  /** A value typed in a sheet that is not a number (a time of day: type "time"); not in the
   *  app's kit, which has no such setting yet. `parse(text)` returns the value or undefined. */
  const inputRow = ({ label, hint, value, display, type = "text", parse = (t) => t, onChange }) =>
    valueRow({
      label, hint, value: display === undefined ? String(value) : display,
      onClick: () => sheet({ title: label }, (close) => inputForm({ label, initial: String(value), type, parse, onSet: (v) => { close(); if (v !== value) onChange(v); } })),
    });

  /** A form's main action under its rows (Save), at the start of the line; = the phone's
   *  Save buttons (MobileUpcoming, MobileLock). */
  const primary = ({ label, onClick, disabled }) =>
    h("div", { class: "hk-actions" }, h("button", { type: "button", class: "hk-primary", disabled: !!disabled, text: label, onclick: onClick }));

  window.hyKit = { h, section, valueRow, switchRow, actionRow, sheet, optionRow, choiceRow, numberRow, inputRow, primary };
})();
