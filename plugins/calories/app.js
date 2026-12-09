"use strict";
// Calories: four sections (Dashboard, Library, Charts, Settings) over one shared day.
(async function () {
  const App = window.CalApp;
  const SECTIONS = [
    ["dashboard", "Dashboard", () => CalDashboard.show()],
    ["presets", "Library", () => CalPresets.show()],
    ["charts", "Charts", () => CalCharts.show()],
    ["settings", "Settings", () => CalSettings.show()],
  ];
  const tabs = document.getElementById("tabs");

  // on the phone the app draws the sections in its own bar (hypomnema.nav); the page's own
  // tabs show only where it does not
  let appBar = false;
  const tellNav = async (id) => {
    try {
      appBar = await hypomnema.nav.set(SECTIONS.map(([sid, label]) => ({ id: sid, label })), id);
    } catch {
      appBar = false;
    }
    tabs.hidden = appBar;
  };
  hypomnema.nav.onSelect((id) => SECTIONS.some((s) => s[0] === id) && App.show(id));

  App.show = async (id) => {
    App.section = id;
    document.body.dataset.section = id; // the Library keeps the page still and scrolls its list
    for (const [sid] of SECTIONS) document.getElementById(sid).hidden = sid !== id;
    window.scrollTo(0, 0);
    tellNav(id);
    tabs.replaceChildren(...SECTIONS.map(([sid, label]) => CalUI.h("button", { class: "tab", role: "tab", "aria-selected": String(sid === id), text: label, onclick: () => App.show(sid) })));
    await CalUI.safe(SECTIONS.find((s) => s[0] === id)[2])();
  };
  App.setDay = (day) => {
    App.day = day;
    CalDashboard.show();
  };
  App.openDay = (day) => {
    App.day = day;
    App.show("dashboard");
  };

  try {
    const info = await hypomnema.host.info();
    App.locale = (info && info.locale) || "en";
    // the phone's layout is known from the theme: wait for it before the first paint, and
    // paint again if it changes (a section draws itself differently on the phone)
    await hypomnema.theme.get();
    let compact = CalUI.compact();
    hypomnema.theme.onChange(() => {
      if (CalUI.compact() === compact) return;
      compact = CalUI.compact();
      App.show(App.section);
    });
    await CalStore.load();
  } catch (e) {
    CalUI.error(e);
    return;
  }
  await App.show("dashboard");
})();
