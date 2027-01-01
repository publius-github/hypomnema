// Hypomnema plugin SDK, API 1. A plugin page loads it with
//   <script src="/_sdk/sdk.js"></script>
// and gets `window.hypomnema`:
//
//   await hypomnema.storage.read("foods.yml")      -> text, or null
//   await hypomnema.storage.write("foods.yml", s)  -> void
//   await hypomnema.storage.list("log")            -> ["2026-12-05.yml", "old/"]
//   await hypomnema.storage.remove("foods.yml")    -> void
//   await hypomnema.theme.get()                    -> { dark, colors, fontFamily, fontSize, compact }
//   hypomnema.theme.onChange((theme) => ...)
//   await hypomnema.host.info()                    -> { apiVersion, locale }
//   await hypomnema.nav.set([{ id, label }], current) -> true when the app's bar shows them
//   hypomnema.nav.onSelect((id) => ...)            a section picked in the app's bar
//   const drop = hypomnema.back.push(close)          the phone's back press calls close (once);
//                                                    drop() when it was closed another way
//   await hypomnema.metrics.overview()             -> { metrics: [{ def, latest, previous, mean }], ... }
//   await hypomnema.metrics.series("weight", "day", 30)   -> { start, end, points }
//   await hypomnema.metrics.since("2026-01-01")    -> [{ metric, date, value }]
//   await hypomnema.metrics.on("weight", date)     -> value, or null
//   await hypomnema.metrics.set("weight", date, 80.5)
//   await hypomnema.metrics.delete("weight", date)
//   await hypomnema.metrics.add(def) / .update(id, def)   (a plugin cannot remove a metric)
//
// The Tracker's metrics need "metrics" in the manifest's permissions.
//
// Storage is the plugin's own folder in the vault (synced with it) and
// needs "storage" in the manifest's permissions. Every call rejects with
// an Error carrying the host's message when it is refused.
//
// The SDK also paints the page in the app's colors: CSS variables
// --hy-surface, --hy-surface-alt, --hy-content, --hy-content-muted,
// --hy-accent, --hy-line, --hy-danger, --hy-warn, --hy-info (blue) and
// --hy-done (the green of finished things) on :root, a body that
// uses them, and the app's font. A page that wants its own look can
// ignore all of it.
(() => {
  const CHANNEL = "hypomnema-plugin";
  const pending = new Map();
  const listeners = new Set();
  let seq = 0;
  let current = null;

  function paint(theme) {
    current = theme;
    const root = document.documentElement;
    const names = {
      surface: "--hy-surface",
      surfaceAlt: "--hy-surface-alt",
      content: "--hy-content",
      contentMuted: "--hy-content-muted",
      accent: "--hy-accent",
      line: "--hy-line",
      danger: "--hy-danger",
      warn: "--hy-warn",
      info: "--hy-info",
      done: "--hy-done",
    };
    for (const [key, name] of Object.entries(names)) {
      if (theme.colors[key]) root.style.setProperty(name, theme.colors[key]);
    }
    root.style.colorScheme = theme.dark ? "dark" : "light";
    root.style.setProperty("--hy-font", theme.fontFamily);
    if (theme.fillMix) root.style.setProperty("--hy-fill-mix", theme.fillMix);
    root.style.fontSize = theme.fontSize;
    // the phone's layout (theme.compact): base.css and a page's own CSS
    // key their phone rules on html[data-compact], as the app's own
    // screens do on html.mobile
    if (theme.compact) root.dataset.compact = "";
    else delete root.dataset.compact;
    listeners.forEach((fn) => fn(theme));
  }

  // the phone's screen shrinks around the on-screen keyboard (src/mobile/keyboard.ts)
  // and this frame with it: the field being typed in stays in sight
  let frameHeight = window.innerHeight;
  window.addEventListener("resize", () => {
    const shrank = window.innerHeight < frameHeight;
    frameHeight = window.innerHeight;
    const field = document.activeElement;
    if (shrank && document.documentElement.hasAttribute("data-compact") && field && field.matches("input, textarea")) {
      field.scrollIntoView({ block: "nearest" });
    }
  });

  window.addEventListener("message", (event) => {
    const m = event.data;
    if (event.source !== parent || !m || m.channel !== CHANNEL) return;
    if (m.type === "theme") {
      paint(m.theme);
    } else if (m.type === "nav") {
      navListeners.forEach((fn) => fn(m.id));
    } else if (m.type === "keyboard") {
      // how much of this frame the on-screen keyboard still covers (PluginPanel.tsx):
      // base.css stands the sheets and screens on it
      document.documentElement.style.setProperty("--hy-keyboard", `${Number(m.inset) || 0}px`);
    } else if (m.type === "back") {
      const top = backSteps.pop();
      syncBack();
      if (top) top();
    } else if (pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.ok) resolve(m.result);
      else reject(new Error(m.error || "refused"));
    }
  });

  // Forms. The page's frame is sandboxed without allow-forms (a form could send the
  // plugin's data out of the app: the CSP does not cover form-action), and there a
  // browser blocks a form's submission before the "submit" event fires, so a form's
  // onsubmit never ran: an Add or Set button did nothing. A submit button's click and
  // Enter in a field fire the event here instead, which runs the page's handler and
  // sends nothing anywhere.
  const fireSubmit = (form, submitter) => {
    if (!form.noValidate && !form.reportValidity()) return;
    const event = typeof SubmitEvent === "function"
      ? new SubmitEvent("submit", { bubbles: true, cancelable: true, submitter })
      : new Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
  };
  const submitButton = (form) =>
    [...form.elements].find((el) => (el.tagName === "BUTTON" || el.type === "submit" || el.type === "image") && (el.getAttribute("type") || "submit").toLowerCase() === "submit");
  document.addEventListener("click", (e) => {
    const button = e.target instanceof Element ? e.target.closest("button, input[type=submit]") : null;
    if (!button || !button.form || button.disabled) return;
    if ((button.getAttribute("type") || "submit").toLowerCase() !== "submit") return;
    e.preventDefault();
    fireSubmit(button.form, button);
  });
  document.addEventListener("keydown", (e) => {
    const field = e.target;
    if (e.key !== "Enter" || e.defaultPrevented || e.isComposing || !(field instanceof HTMLInputElement) || !field.form) return;
    if (["button", "submit", "reset", "checkbox", "radio", "file", "image", "color", "range"].includes(field.type)) return;
    const button = submitButton(field.form);
    if (button && button.disabled) return; // as a browser does: no implicit submit past a disabled button
    e.preventDefault();
    fireSubmit(field.form, button || null);
  });

  const navListeners = new Set();
  // the page's own back steps, newest last: the phone's back press closes the newest
  const backSteps = [];
  const syncBack = () => call("back.depth", { depth: backSteps.length }).catch(() => {});

  function call(method, args) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      parent.postMessage({ channel: CHANNEL, id, method, args: args || {} }, "*");
    });
  }

  const style = document.createElement("style");
  style.textContent =
    ":where(body){margin:0;padding:16px;background:var(--hy-surface,#1e1e1e);" +
    "color:var(--hy-content,#ddd);font-family:var(--hy-font,system-ui,sans-serif);}";
  document.head.appendChild(style);

  window.hypomnema = {
    storage: {
      read: (path) => call("storage.read", { path }),
      write: (path, content) => call("storage.write", { path, content }),
      list: (dir) => call("storage.list", { dir: dir || "" }),
      remove: (path) => call("storage.remove", { path }),
    },
    theme: {
      get: () => (current ? Promise.resolve(current) : call("theme.get")),
      onChange: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    },
    host: { info: () => call("host.info") },
    // the page's sections (Dashboard, Library...) for the app's own bar on the phone:
    // set() resolves true when the app draws them (then hide the page's own tabs), false
    // where it does not (the desktop); call it again when the section changes.
    // onSelect(fn) hears a section picked in the app's bar
    nav: {
      set: (sections, current) => call("nav.set", { sections, current }),
      onSelect: (fn) => {
        navListeners.add(fn);
        return () => navListeners.delete(fn);
      },
    },
    // a step the phone's back press undoes (closing a sheet, leaving a sub-screen):
    // push(fn) returns a function that drops the step when it is undone some other way
    back: {
      push: (fn) => {
        backSteps.push(fn);
        syncBack();
        return () => {
          const i = backSteps.lastIndexOf(fn);
          if (i < 0) return;
          backSteps.splice(i, 1);
          syncBack();
        };
      },
    },
    metrics: {
      overview: () => call("metrics.overview"),
      series: (metric, unit, count) => call("metrics.series", { metric, unit, count }),
      on: (metric, date) => call("metrics.on", { metric, date }),
      since: (from) => call("metrics.since", { from }),
      set: (metric, date, value) => call("metrics.set", { metric, date, value }),
      delete: (metric, date) => call("metrics.delete", { metric, date }),
      add: (def) => call("metrics.add", { def }),
      update: (id, def) => call("metrics.update", { id, def }),
    },
  };
  call("theme.get").then(paint, () => {});
})();
