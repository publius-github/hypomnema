# Hypomnema: instructions for Claude

Hypomnema is a Tauri 2 app (Rust core in `src-tauri`, React + TypeScript in `src`) with a desktop
and a phone (Android) interface, and sandboxed plugins (`plugins/`) that draw their own pages
through a small SDK (`plugins/_sdk`). Architecture: `docs/general/ARCHITECTURE.md`; plugins:
`docs/general/PLUGINS.md`.

## UI: reuse the element the app already has

The app should read as one product: a control looks and behaves the same wherever it appears,
on the desktop, on the phone and inside a plugin. Drift creeps in when a feature draws its own
version of something that already exists (a second date navigator, a second kind of tab, a
dropdown where the phone uses a bottom sheet), so every new piece of UI starts from what is
already there.

### Before adding or changing any UI element

1. Name what you are about to build in plain terms: a date navigator, a tab switch, a setting
   with a value, a row with actions, a menu of choices, an add field, a confirmation.
2. Look for the same element in the app, on the platform you are building for:
   - **Desktop:** `src/components/` (forms in `form.tsx`, dialogs in `dialogs.tsx`, date fields
     in `dateFields.tsx`, row edit buttons in `rowForms.tsx`, settings groups in
     `SettingsGroup.tsx`, `TabBar.tsx`, the Tracker's period switch in `PeriodBar.tsx`, `ScheduleBuilder.tsx`, icons in `icons.tsx`) and the
     shared utilities in `src/styles.css` (`input`, `btn-primary`, `btn-secondary`, `btn-ghost`, `btn-danger`).
   - **Phone:** `src/mobile/controls.tsx` (`BAR`, `ROW`, `TEXT`, `BUTTON`, `BUTTON_PRIMARY`,
     `BUTTON_DANGER`, `FIELD`, `ADD_FIELD`, `ADD_BUTTON`, `AddBar` (the foot of a screen that makes things by name: a "+ Task" button per kind that turns into the field), `EditActions` (Save and Delete ending a row's editor), `CHOICE_BUTTON` (one choice of a few, in the content),
     `Toggle`), `src/mobile/settings/rows.tsx` (`Section`, `ValueRow`, `SwitchRow`,
     `NumberRow`, `ChoiceRow`, `ActionRow`, `Sheet`, `SelectField` for a choice inside a form), `src/mobile/DayHeader.tsx` (the day
     navigator), `src/mobile/JumpList.tsx` (a tree of places to jump to: groups with their rows
     indented), `src/mobile/WritingArea.tsx` (the Journal's and a note's textarea), the Lists/Checklists tab switch in `src/mobile/MobileLists.tsx`.
   - **Plugins:** `plugins/_sdk/base.css` and the SDK modules (`chart.js`, `metric-card.js`,
     `icons.js`); on the phone (`html[data-compact]`) `kit.js` (`hyKit`), the mirror of the
     phone kit above, with `hypomnema.back` for the phone's back press.
3. If it exists, use it, or match it exactly (sizes, spacing, type, colors, behaviour such as
   "tap the row to edit", "a value opens a sheet"). Grep for a similar screen and copy its
   pattern rather than inventing one.
4. If it does not exist, build it once as a shared piece in the kit for that platform (the
   files above), with a comment on what it is for, and use it from there. Avoid one-off styling
   inside a feature: the next feature will need the same thing.
5. If a deviation is truly needed, say so in your reply with the reason, so the user decides.

### Keep the two kits in step

Plugins cannot load the app's React components, so the plugin SDK mirrors them in plain
JS/CSS. Each mirrored rule carries a comment naming its source (for example
`/* = controls.tsx ROW */`). When you change a shared element in `src/components`,
`src/mobile` or `src/styles.css`, update its mirror in `plugins/_sdk` in the same change, and
the other way round.

### Platform conventions to follow

- **Phone:** one control size: every button and one-line field in a screen's content is 34px
  (`BUTTON`, `BUTTON_PRIMARY`, `BUTTON_DANGER`, `FIELD`; in plugins the kit's buttons and, on
  the phone, `.btn` / `.input`), never a bigger or smaller one, and at least 88px wide (`ACTION_WIDTH`), so short words make equal buttons; an outline or the accent fill means "press", a tinted area without an outline means "the chosen one of a few"; a list's rows (`ROW`) and the
  bar's icons stay 44px, a settings row (`rows.tsx`, `.hk-row`) at least 48px, the Android
  settings height; one spacing: blocks stand 8px from the screen's edges and from each other (the Day's
  cards: `p-2`, `mb-2`), a card's content 12px inside it (`p-3`; in plugins `.page`, `.stack`
  and `.card` do this on the phone); the body type is `TEXT` (15px); a whole row is the
  touch target; a value or a choice is picked in a `Sheet` from the bottom, not edited inline
  or in a dropdown; destructive actions live inside the editor, not next to the row; back is the
  system back gesture (`useBackStep`).
- **Desktop:** the shared utilities and components above; hover may reveal row tools.
