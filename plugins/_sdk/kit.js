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

  /** = Section: an accent caption over rows parted by hairlines, a footnote under them.
   *  Beyond the app's: `aside`, a figure at the caption's right (a meal's kcal), and
   *  `onTitle`, which makes the caption a button (a sheet of the group's actions). */
  function section({ title, footer, aside, onTitle } = {}, ...rows) {
    let caption = null;
    if (title) {
      const kids = [h("span", { class: "hk-section-name", text: title }), aside ? h("span", { class: "hk-section-aside", text: aside }) : null];
      caption = onTitle
        ? h("h3", { class: "hk-section-title" }, h("button", { type: "button", class: "hk-section-button", onclick: onTitle }, ...kids))
        : h("h3", { class: "hk-section-title" + (aside ? " hk-section-split" : "") }, ...kids);
    }
    return h("section", { class: "hk-section" },
      caption,
      h("div", { class: "hk-rows" }, ...rows),
      footer ? h("p", { class: "hk-footer", text: footer }) : null);
  }

  /** = a plain list's row (controls.tsx ROW: px-4 py-2.5, TEXT), as the notes, journal and
   *  search lists: a title, a muted line under it, a muted figure on the right. */
  const listRow = ({ title, sub, trailing, onClick }) =>
    h(onClick ? "button" : "div", { type: onClick ? "button" : null, class: "hk-list-row", onclick: onClick },
      h("span", { class: "hk-text" }, h("span", { class: "hk-list-title", text: title }), sub ? h("span", { class: "hk-hint", text: sub }) : null),
      trailing ? h("span", { class: "hk-list-trailing", text: trailing }) : null);

  /** = RowText: the name, the hint under it. */
  const rowText = (label, hint) =>
    h("span", { class: "hk-text" }, h("span", { class: "hk-label", text: label }), hint ? h("span", { class: "hk-hint", text: hint }) : null);

  /** = ValueRow: the value on the right in the accent; a tap opens its sheet. Without
   *  onClick the row only shows the value (one worked out from others). */
  const valueRow = ({ label, hint, value, onClick }) =>
    onClick
      ? h("button", { type: "button", class: "hk-row", onclick: onClick }, rowText(label, hint), h("span", { class: "hk-value", text: value }))
      : h("div", { class: "hk-row" }, rowText(label, hint), h("span", { class: "hk-value hk-value-static", text: value }));

  /** = SwitchRow (SwitchKnob): the whole row is the switch. It turns on the tap itself, as
   *  segmented does, so a page that does not rebuild the row still shows the new state and
   *  the next tap sends the opposite value, not the same one again. */
  function switchRow({ label, hint, checked, onChange }) {
    let on = !!checked;
    const row = h("button", { type: "button", role: "switch", "aria-checked": String(on), "aria-label": label, class: "hk-row", onclick: () => { on = !on; row.setAttribute("aria-checked", String(on)); onChange(on); } },
      rowText(label, hint), h("span", { class: "hk-switch", "aria-hidden": "true" }));
    return row;
  }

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
    // only a tap that began on the backdrop closes it (= Sheet): one on the sheet's button
    // that moved as the keyboard went down lands on the backdrop too
    let downOnBackdrop = false;
    const backdrop = h("div", { class: "hk-backdrop", role: "presentation", onpointerdown: (e) => { downOnBackdrop = e.target === backdrop; }, onclick: (e) => { if (e.target === backdrop && downOnBackdrop) close(); } }, box);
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

  /** = SelectField: a choice inside a form, a 34px field showing the current one that opens
   *  the choices' sheet (never a native dropdown). [{ value, label, hint? }]; with `value`
   *  null it shows `placeholder`. Returns the field; `onChange(value)`. */
  function selectField({ label, value, options, onChange, placeholder, disabled }) {
    const current = options.find((o) => o.value === value);
    return h("button", {
      type: "button", class: "hk-input hk-select", "aria-label": label, "aria-haspopup": "dialog", disabled: !!disabled,
      onclick: () => sheet({ title: label }, (close) =>
        h("div", { role: "radiogroup", "aria-label": label }, options.map((o) =>
          optionRow({ label: o.label, hint: o.hint, selected: o.value === value, onClick: () => { close(); if (o.value !== value) onChange(o.value); } })))),
    },
      h("span", { class: "hk-select-text" + (current ? "" : " hk-select-empty"), text: current ? current.label : placeholder || "" }),
      h("span", { class: "hk-trailing", "aria-hidden": "true", text: "▾" }));
  }

  /** The field and Set button at the foot of a sheet, for a value typed in. */
  function inputForm({ label, initial, type = "text", inputmode, parse, onSet, action = "Set", placeholder }) {
    const input = h("input", { class: "hk-input", type, inputmode, value: initial, placeholder, "aria-label": label });
    const set = h("button", { type: "submit", class: "hk-set", text: action });
    const check = () => (set.disabled = parse(input.value) === undefined);
    input.addEventListener("input", check);
    check();
    setTimeout(() => input.focus(), 0);
    return h("form", { class: "hk-form", onsubmit: (e) => { e.preventDefault(); const v = parse(input.value); if (v !== undefined) onSet(v); } }, input, set);
  }

  /** The number parser of numberRow: "," as a decimal mark, within min..max, whole when
   *  decimals is 0; undefined for anything else. */
  const numberParser = (min, max, decimals) => (text) => {
    const n = Number(String(text).trim().replace(",", "."));
    if (String(text).trim() === "" || !Number.isFinite(n) || n < min || n > max) return undefined;
    if (decimals === 0 && !Number.isInteger(n)) return undefined;
    return decimals === 0 ? n : Math.round(n * 10 ** decimals) / 10 ** decimals;
  };

  /** A number asked for in a sheet of its own, without a row (a figure tapped in a card:
   *  the day's weight): `hint` over the field, `rows(close)` under it for more. */
  const askNumber = ({ title, hint, value, min, max, decimals = 0, action = "Set", placeholder, rows, onSet }) =>
    sheet({ title }, (close) => [
      hint ? h("p", { class: "hk-footer hk-sheet-hint", text: hint }) : null,
      inputForm({
        label: title, initial: value === null || value === undefined ? "" : String(value), placeholder,
        type: decimals === 0 ? "number" : "text", inputmode: decimals === 0 ? "numeric" : "decimal",
        parse: numberParser(min, max, decimals), action, onSet: (v) => { close(); onSet(v); },
      }),
      rows ? rows(close) : null,
    ]);

  /** = NumberRow: a number picked from the usual values, with Custom for the rest. With no
   *  presets the sheet opens on the field. Beyond the app's: `decimals` (0 = whole
   *  numbers), and `optional` for a value that may be left unset (null; "Not set"). */
  function numberRow({ label, hint, value, presets = [], min, max, format = String, decimals = 0, optional = false, onChange }) {
    const shown = (n) => (n === null || n === undefined ? "Not set" : format(n));
    const parse = numberParser(min, max, decimals);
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
      label, hint, value: display === undefined ? (value === null || value === undefined ? "Not set" : String(value)) : display,
      // an unset value opens on an empty field, not on the word "null"
      onClick: () => sheet({ title: label }, (close) => inputForm({ label, initial: value === null || value === undefined ? "" : String(value), type, parse, onSet: (v) => { close(); if (v !== value) onChange(v); } })),
    });

  /** = the phone's plain bordered button, alone on its line (MobileReminders' Add). */
  const secondary = ({ label, icon, onClick }) =>
    h("div", { class: "hk-actions" }, h("button", { type: "button", class: "hk-secondary", onclick: onClick }, icon || null, label));

  /** A form's main action under its rows (Save), at the start of the line; = the phone's
   *  Save buttons (MobileUpcoming, MobileLock). */
  const primary = ({ label, onClick, disabled }) =>
    h("div", { class: "hk-actions" }, h("button", { type: "button", class: "hk-primary", disabled: !!disabled, text: label, onclick: onClick }));

  // ---- screens ------------------------------------------------------------------------
  const CHEVRON = (back) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: "24", height: "24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", back ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6");
    svg.append(path);
    return svg;
  };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const shift = (day, n) => { const d = new Date(`${day}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
  /** = DayHeader's dayLabel: Today / Tomorrow / Yesterday, else "Wednesday, 9 Dec". */
  const dayLabel = (day, today) => {
    if (day === today) return "Today";
    if (day === shift(today, 1)) return "Tomorrow";
    if (day === shift(today, -1)) return "Yesterday";
    return new Date(`${day}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
  };
  const dateLine = (day) => new Date(`${day}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  /** = DayHeader (src/mobile/DayHeader.tsx), the Day's and the Journal's: ‹ the day's name
   *  over its date › in the middle - the name opens the system calendar - and Today on the
   *  right away from today. `left` and `right` fill the side slots. It stays at the top of
   *  the page as the page scrolls. */
  function dayHeader({ date, today, onDate, left, right }) {
    const pick = h("input", { type: "date", value: date, "aria-label": "Jump to date", class: "hk-day-pick", onchange: (e) => e.target.value && onDate(e.target.value) });
    return h("header", { class: "hk-bar hk-day" },
      h("div", { class: "hk-day-side" }, left || null),
      h("div", { class: "hk-day-mid" },
        h("button", { type: "button", class: "hk-icon-button", "aria-label": "Previous day", onclick: () => onDate(shift(date, -1)) }, CHEVRON(true)),
        h("label", { class: "hk-day-label" },
          h("div", { class: "hk-day-name", text: dayLabel(date, today) }),
          h("div", { class: "hk-day-date", text: dateLine(date) }),
          pick),
        h("button", { type: "button", class: "hk-icon-button", "aria-label": "Next day", onclick: () => onDate(shift(date, 1)) }, CHEVRON(false))),
      h("div", { class: "hk-day-side hk-day-right" },
        date !== today ? h("button", { type: "button", class: "hk-today", "aria-label": "Back to today", text: "Today", onclick: () => onDate(today) }) : null,
        right || null));
  }

  /** = the phone's full-screen editor (MobileTaskEditor): a bar with Back and a muted
   *  label at its right over a body that scrolls; back and the phone's back press close it.
   *  `build(close)` gives the body; returns { close, paint } (paint rebuilds the body).
   *  `leave(proceed)`, when given, is asked before Back closes it: it returns false to stay
   *  (and calls proceed() once the user agrees - a "throw away your changes?" sheet). */
  function screen({ label, onClose, leave }, build) {
    let drop = () => {};
    let open = true;
    const pushBack = () => {
      if (window.hypomnema && hypomnema.back) drop = hypomnema.back.push(() => { drop = () => {}; tryClose(); });
    };
    const tryClose = () => {
      if (leave && leave(close) === false) {
        if (open) pushBack();
        return;
      }
      close();
    };
    const close = () => {
      if (!open) return;
      open = false;
      drop();
      box.remove();
      document.documentElement.classList.remove("hk-screen-open");
      if (onClose) onClose();
    };
    const body = h("div", { class: "hk-screen-body" });
    const box = h("div", { class: "hk-screen", role: "dialog", "aria-modal": "true", "aria-label": label || "Back" },
      h("header", { class: "hk-bar hk-screen-bar" },
        // = controls.tsx BackButton: the drawn chevron and the word, 44px tall
        h("button", { type: "button", class: "hk-back", "aria-label": "Back", onclick: () => { drop(); drop = () => {}; tryClose(); } }, CHEVRON(true), h("span", { text: "Back" })),
        label ? h("span", { class: "hk-screen-label", text: label }) : null),
      body);
    const paint = () => body.replaceChildren(...[build(close)].flat().filter(Boolean));
    paint();
    document.body.append(box);
    // the page under it stays where it was and does not scroll along
    document.documentElement.classList.add("hk-screen-open");
    pushBack();
    return { close, paint };
  }

  /** = the add row the Day and a list end with (controls.tsx ADD_FIELD and ADD_BUTTON over a
   *  hairline, p-2), held at the bottom of the page. Here the field is a button that opens
   *  the plugin's own add screen, where the typing happens. */
  const addBar = ({ placeholder, action = "Add", onClick }) =>
    h("div", { class: "hk-add-bar" },
      h("button", { type: "button", class: "hk-add-field", text: placeholder, onclick: onClick }),
      h("button", { type: "button", class: "hk-add-button", text: action, onclick: onClick }));

  /** = controls.tsx AddBar, the foot of the Lists index and Notes: what the field makes as a switch over it
   *  (List / Group there), the real field and Add, p-2 gap-2 over a hairline. Enter or Add
   *  calls `onAdd(text, kind)` with the trimmed text ("" allowed: the editor that opens asks
   *  for the name) and empties the field. `kinds` [{ value, label }]; without it, no switch. */
  function addRow({ placeholder, action = "Add", kinds, kind, onAdd, onKind }) {
    let current = kind !== undefined ? kind : kinds && kinds[0].value;
    const input = h("input", { class: "hk-add-field", type: "text", placeholder, "aria-label": placeholder, enterkeyhint: "done" });
    const go = () => { const text = input.value.trim(); input.value = ""; input.blur(); onAdd(text, current); };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); go(); } });
    return h("div", { class: "hk-add-bar hk-add-row" },
      kinds ? segmented({ label: "What to add", options: kinds, value: current, onChange: (v) => { current = v; if (onKind) onKind(v); } }) : null,
      h("div", { class: "hk-add-line" }, input, h("button", { type: "button", class: "hk-add-button", text: action, onclick: go })));
  }

  /** = ADD_FIELD as a real field (a search at the top of an add screen). */
  const field = (props) => h("input", { class: "hk-add-field", ...props });

  /** = the task editor's textarea (rounded-lg border border-line bg-surface-alt px-3 py-2). */
  const textarea = (props) => h("textarea", { class: "hk-textarea", ...props });

  /** Content that is not a row (a field, a note) inside a section: px-4 py-3, as the vault
   *  path in Settings > Vault. */
  const block = (...kids) => h("div", { class: "hk-block" }, ...kids);

  // ---- forms: a screen of fields, where a settings list of rows would be one tap too many ----
  /** = the task editor's and a list editor's field caption (MobileTaskEditor, MobileLists):
   *  text-xs uppercase tracking-wide text-content-muted over the control(s), gap-1; a muted
   *  `hint` under them (live: pass an element to change later). */
  const labeled = ({ label, hint }, ...controls) =>
    // a <label> only round a field: one round buttons would hand every tap on it to the first
    h(controls.every((c) => c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement || c instanceof HTMLSelectElement) ? "label" : "div", { class: "hk-labeled" },
      h("span", { class: "hk-caption", text: label }),
      ...controls,
      hint ? (typeof hint === "string" ? h("span", { class: "hk-hint", text: hint }) : hint) : null);

  /** = controls.tsx FIELD on bg-surface-alt (the task editor's fields): 34px, 15px type. */
  const input = (props) => h("input", { class: "hk-input", ...props });

  /** = controls.tsx CHOICE in a form (SegmentedSwitch on the phone, the Lists index's
   *  List/Group): equal buttons, the chosen one bg-accent/15 text-accent, aria-pressed as
   *  the app's and .seg. [{ value, label }]; `onChange(value)`. */
  function segmented({ label, options, value, onChange }) {
    const box = h("div", { class: "hk-segmented", role: "group", "aria-label": label });
    const paint = (current) => box.replaceChildren(...options.map((o) =>
      h("button", { type: "button", "aria-pressed": String(o.value === current), text: o.label,
        onclick: () => { if (o.value !== current) { paint(o.value); onChange(o.value); } } })));
    paint(value);
    return box;
  }

  window.hyKit = { h, section, listRow, valueRow, switchRow, actionRow, sheet, optionRow, choiceRow, selectField, numberRow, inputRow, askNumber, inputForm, primary, secondary, dayHeader, screen, addBar, addRow, field, textarea, block, dayLabel, labeled, input, segmented };
})();
