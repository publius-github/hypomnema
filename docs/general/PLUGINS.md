# Plugins

A plugin adds one page to the left bar: a small web page that keeps its own data in the vault. Plugins live in this repository under `plugins/<id>/`, ship inside the installer and are switched on per device in Settings > Plugins. They cannot be installed from outside the build: a new plugin arrives through a pull request and a release.

Plugins run on the desktop and on the phone. A desktop install reads them from its resource folder; a phone build carries them in its binary (`build.rs`), and each plugin switched on there gets an entry in More. On the phone the theme says `compact: true` and the SDK sets `html[data-compact]`: `_sdk/base.css` then follows the app's phone rules (16px page padding, text a weight heavier, the metric chart 120 high), and a page keys its own phone CSS on the same attribute.

## A plugin's folder

```
plugins/calories/
  manifest.json
  index.html        # the page; any other files it loads sit beside it
  app.js style.css
```

`plugins/example/` is the smallest working one (a note kept in its folder); copy it to start another. Folders starting with `_` (`_sdk`) belong to the build and are not plugins.

`manifest.json`:

| Field | |
| --- | --- |
| `id` | The folder name: lowercase letters, digits and `-`, starting with a letter or digit, 40 characters at most. |
| `name` | The page's name in the left bar and Settings. |
| `description`, `version` | Shown in Settings > Plugins. |
| `apiVersion` | The plugin API the page is written for (1 today). A build with an older API lists the plugin with the reason and will not switch it on. |
| `icon` | One of the app's icons (`src/components/icons.tsx`, e.g. `chart`, `list`, `pencil`); anything else falls back to `grid`. |
| `entry` | The page, `index.html` by default. |
| `permissions` | What the page asks for. `storage` (the plugin's own folder) and `metrics` (the Tracker's metrics); an unknown one marks the manifest broken. |

A manifest that cannot be used is still listed in Settings > Plugins, with what is wrong with it.

## What the page can do

The page runs in an `<iframe sandbox="allow-scripts">` served from `hyplugin://` with its own Content-Security-Policy: its own scripts and styles only, no network, no frames, no `eval`, no cookies or `localStorage`. It has an opaque origin, so it cannot read the app's page. The sandbox also has no `allow-forms`, `allow-modals` or `allow-popups`: a `<form>` never submits (use click and Enter handlers), and `alert`, `confirm` and `window.open` do nothing. Tauri injects its IPC object into every frame, so `window.__TAURI_INTERNALS__` exists in a plugin page, but a command called through it never reaches the core; do not rely on it either way. The one way out is `postMessage` to the host, wrapped by the SDK:

```html
<script src="/_sdk/sdk.js"></script>
```

```js
await hypomnema.storage.read("foods.yml");       // text, or null when there is no such file
await hypomnema.storage.write("foods.yml", text);
await hypomnema.storage.list("log");             // ["2026-12-05.yml", "old/"]  ("" = the root)
await hypomnema.storage.remove("foods.yml");
await hypomnema.theme.get();                     // { dark, colors, fontFamily, fontSize, compact }
hypomnema.theme.onChange((theme) => { /* ... */ });
await hypomnema.host.info();                     // { apiVersion, locale }
const drop = hypomnema.back.push(close);         // the phone's back press calls close
await hypomnema.nav.set([{ id, label }], current); // true when the phone's bar shows them
hypomnema.nav.onSelect((id) => { /* ... */ });   // a section picked in that bar
```

Every call rejects with an `Error` that carries the reason when it is refused.

**Storage** is the plugin's own folder, `.hypomnema/plugins-data/<id>/` of the vault, and works only while the plugin is switched on and declares `storage`. A path is made of plain names (no `..`, drive letters, backslashes or names starting with a dot) with the extension `.yml`, `.yaml`, `.md`, `.json`, `.txt` or `.csv`; a file is at most 1 MiB and a plugin holds at most 2000 of them. Writes are atomic.

The folder syncs with the vault. Merging two devices' edits of one file is line-wise, so keep what changes often in many small files (one per day, one per entry) rather than in one large one. Whether a plugin is switched on does not sync (`plugins_enabled` in this device's `app.yml`), the data does.

**Theme.** The SDK paints the page in the app's colors: the CSS variables `--hy-surface`, `--hy-surface-alt`, `--hy-content`, `--hy-content-muted`, `--hy-accent`, `--hy-line`, `--hy-danger`, `--hy-warn`, `--hy-info` (blue) and `--hy-done` (the green of finished things) on `:root`, `--hy-fill-mix` (how much accent a filled button keeps), the font in `--hy-font`, a body that uses them and the app's base font size, all kept current when the theme or the colors change. A page may ignore them.

**Base styles.** `<link rel="stylesheet" href="/_sdk/base.css">` gives the app's own controls at the app's sizes, drawn from those variables: buttons (`.btn`, `.btn-primary` for the one main action of a screen, `.btn-danger`, `.btn-ghost` for quiet row tools, `.btn-icon`, `.btn-sm`, `.link`), `.seg` (a switch between views inside a page; `.tabs` with `.tab` is for top-level pages), `.period-bar` (the Tracker's days/weeks/months switch with its range dropdown), `.chip`, `.input`, `.card` (one plate, never nested; `.divided` sets off a part of it), `.item` (a list row, with `.tools` that show on hover), `.menu` (a popover), `.toast`, three heading levels (`.h-card`, the ruled settings group `.sgroup-head`, the accent category `.cat`), settings fields (`.sfield`, `.sfields`), figures (`.stats` with `.stat`), `.row`, `.muted`, and `.page`, a column centered like the Tracker's. Status colors mark state and data, never a button's fill. A plugin that wants to look native uses them instead of its own styles. **Icons.** `<script src="/_sdk/icons.js"></script>` adds `hyIcon(name)`, the app's outline icons as an `<svg>` sized to the text (close, more, plus, check, alert, pencil, trash, copy, search, chevrons), so a plugin does not draw ✕ or ⋯ from a font. **Phone kit.** `<script src="/_sdk/kit.js"></script>` adds `hyKit`, the app's phone settings rows (a mirror of `src/mobile/settings/rows.tsx`, styled by the `.hk-*` rules of `base.css`): `section`, `valueRow`, `switchRow`, `actionRow`, `choiceRow`, `selectField` (a choice inside a form: a field that opens the same sheet), `numberRow`, `inputRow`, `askNumber`, `primary` and `sheet`, a sheet over the bottom of the page; and the phone's screens: `dayHeader` (the Day's ‹ day › header), `listRow` (a plain list's row), `screen` (a full-screen editor with ‹ Back, as the task editor), `addBar` and `field` (the Day's add row). One row per setting, the whole row the touch target, a value picked in a sheet rather than edited in the row. Put the rows in an element with class `hk-bleed` inside `.page` and they run edge to edge on the phone, as the app's settings do. A page draws them when `html[data-compact]` is set. **Back.** `hypomnema.back.push(close)` registers a step the phone's back press undoes (an open sheet, a sub-screen): while the page holds any, a press goes to the page, newest step first, instead of the app; the function it returns drops the step when it was undone some other way. `hyKit.sheet` and `hyKit.screen` do this themselves. **Sections.** A page with several sections (Dashboard, Library...) passes them to `hypomnema.nav.set(sections, current)` and calls it again when it moves to another one itself. On the phone the app then draws them in its own bar, as the Lists/Checklists switch, and the call resolves `true`: the page hides its own tabs and follows `hypomnema.nav.onSelect`. On the desktop it resolves `false` and the page keeps its tabs. **Metrics.** With `"metrics"` in the manifest the page gets `hypomnema.metrics`: `overview()`, `series(id, unit, count)`, `since(from)`, `on(id, date)`, `set(id, date, value)`, `delete(id, date)`, `add(def)` and `update(id, def)`, the Tracker's own commands (`metrics.yml` and the measurements). A plugin can add and change a metric but never remove one (`update` with no definition is refused), so deleting stays in the Tracker. **Metric card.** `const { mountMetricCard } = await import(new URL("/_sdk/metric-card.js", document.baseURI).href)` mounts the Tracker's card for one metric over those calls: the name, where it stands and its pace over the chart (a picked point takes that place), the goal, the day it is reached and the keys in the legend under it, the row to enter or correct a day, and the form that changes the metric (goal included). `entry: false` leaves the row out for values that come from elsewhere; `chart` and `extra` bend the chart and add the plugin's own figures under it. **Charts.** `const { mountChart, seriesOf, pace, goalDate } = await import(new URL("/_sdk/chart.js", document.baseURI).href)` (a bare `"/_sdk/chart.js"` does not resolve inside the sandbox) is the Tracker's own metric chart (the app mounts the same file): a line over a time axis with the day, week and month views, a seven-day mean line over faint dots for `line: "mean"`, the goal as a dashed line, hover and tap to pick a point (a second tap lets it go); under the chart, past a hairline, only the keys of the lines and colours (`legend`, `goalLabel`), and the picked point unless `onActive` hands it to the caller (the metric card shows it in place of its value). `seriesOf(rows, { unit, count, today })` builds its series from `{date, value}` rows the way the backend does; a plugin bends the base with `bars` (columns from zero instead of a line), `lines` (more dashed lines), `dotColor` and `note`. The header of `chart.js` documents the whole interface.

## How it is wired

- `src-tauri/src/plugins.rs`: the `hyplugin://` scheme (files inside `plugins/` only, symlinks included; WebView2 reaches it as `http://hyplugin.localhost`), `plugin_list` (reads the manifests) and the four `plugin_storage_*` commands behind `storage.*`, which re-check that the plugin is on in this vault and has the permission.
- `src/plugins/`: `PluginPanel.tsx` (the iframe; it hears only its own frame's window), `bridge.ts` (the message router: ignores what is not a well-formed request, enforces the permission, answers refusals with a reason), `theme.ts`, `url.ts`.
- A plugin that is on has `plugin:<id>` in `section_order` (`AppConfig::sanitized` adds it at the end of the bar and drops it again when the plugin goes off), so it moves and hides like any page. The Plugins tab is `src/sections/settings/PluginsTab.tsx`.
- `plugins/` goes into the installer as a resource (`bundle.resources` in `tauri.conf.json`); a dev build reads the repository's folder directly.

The API is small on purpose: whatever the SDK offers has to keep working for as long as a plugin uses it, so a method is added only when a plugin needs it, and a changed meaning is a new `apiVersion`.
