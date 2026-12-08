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

  App.show = async (id) => {
    App.section = id;
    document.body.dataset.section = id; // the Library keeps the page still and scrolls its list
    for (const [sid] of SECTIONS) document.getElementById(sid).hidden = sid !== id;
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
    await CalStore.load();
  } catch (e) {
    CalUI.error(e);
    return;
  }
  await App.show("dashboard");
})();
