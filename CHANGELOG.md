# Changelog

Every version of Hypomnema, newest first. Versions before 1.0 are development builds; history before 0.56.0 lives in the git log.

## 0.154.51 - 2026-12-10

- Phone Lists: the side scrubber marks each list in its own colour, as the Day marks its sections.
- The README's phone screenshots are retaken on the current interface, with Journal, Upcoming and Tracker added.

## 0.154.50 - 2026-12-10

- Security: serde_json updated to 1.0.157 for three advisories in JSON parsing (RUSTSEC-2026-0649, -0650, -0659).

## 0.154.49 - 2026-12-10

- Phone Reminders is laid out as on the desktop: three tabs (Focus, Reminders, Schedule), each a plain list with + Add at the top; tap a row to edit it in place, with Save and Delete inside.
- Phone Review: the week's figures sit in a grid of three with Weekly note under them, instead of one cramped row where the labels overlapped.
- Diaita on the phone: the Library's add row picks Set, Dish or Food above a real name field; Add opens that editor with the name already filled in, with no extra menu in between.

## 0.154.48 - 2026-12-10

- Building the Android app from source on Windows no longer needs WSL: `scripts/android/build.ps1` builds the APK in PowerShell. It finds the Android Studio SDK, NDK and JDK, signs with your release key, and prints the signer at the end.

## 0.154.47 - 2026-12-10

- On the phone, every switch between a few views or choices looks the same as the Lists / Checklists one at the top of Lists. That covers Upcoming's Scheduled / Birthdays / Recurring, a plugin's sections, the Tracker's days / weeks / months, the period switches inside plugins, and List / Group under the lists.

## 0.154.46 - 2026-12-10

- A weight you log in Diaita shows up in the Tracker's weight chart right away, with no restart.
- Plugin buttons that submit a form (Add, Set, Save in a sheet, the value field on a metric card) work again. Before this, logging a food by its grams or setting the grams of an ingredient did nothing.
- On the phone, sheets with a field now sit above the keyboard instead of under it. A tap that starts on a sheet's button no longer closes the sheet when the keyboard goes down.
- Diaita on the phone: picking a food or a dish opens one grams sheet. It shows the kcal per 100 g, quick amounts (100 g, a portion), what the grams come to, and the meal as a switch. A food you add to a set or a dish asks for its grams straight away.
- Diaita's Library on the phone: a set, dish or food opens as a form with its fields on the screen. Ingredients are cards: tap one to change its grams, or ✕ to take it out.
- Dates on the phone read day first ("10 Dec 2026") in the task editor, Upcoming, the Tracker and plugin metric cards, the same as on the desktop, whatever the phone's language.
- Fields on the phone get the accent border when focused, instead of a bright white ring.
- Reminders on the phone follow the phone's layout: each file is a list of full-width rows. Tapping a row opens its editor in a sheet, with its text, order or schedule and Delete, and each list ends with an Add row.
- Upcoming on the phone cuts a long entry to three lines with an ellipsis. Tap it to see the rest.

## 0.154.45 - 2026-12-09

- The Calories plugin is now called Diaita, with a short description. Its data stays where it was.
- The More tab on the phone is split into groups: the app's own screens first, then the plugins you have switched on under a "Plugins" heading (each description on one line, "Manage plugins" at the end), then Settings.
- Plugin pages on the phone: the day header no longer has extra space under "Today", and the Library's add row sits at the same distance from the bottom as the Dashboard's.

## 0.154.44 - 2026-12-09

- Charts are quieter. The header shows the current value with its trend beside it; tap a point on the chart and its date and value take that place, tap it again to go back. Under the chart there are only the keys (goal, reference lines, colours). The plugin's own figures, such as days logged and the daily average, sit below their own dividing line. A metric's description is shown in its edit form instead of on the card.
- One spacing on the phone: blocks stand 8px from the screen's edges and from each other, as the Day's cards do, and a card's content sits 12px inside it, in the Tracker and in plugins.
- On the phone, the Tracker's "Metrics" heading is gone; a new metric is added with the + in the screen's top bar, next to the section index.

## 0.154.43 - 2026-12-09

- Charts are no longer buried in text: over a chart there is only its name and current value. The picked day, the trend, the goal (and when it is reached), what the lines and colours mean and the metric's description sit in a legend under the chart, set off by a thin line.
- The Days / Weeks / Months switch has buttons of one width, and on the phone the range dropdown fills the rest of the row, in the Tracker (metrics and habits) and in plugin charts alike. The selected button keeps the rounded ends.
- The Tracker's "New metric" is now "+ Metric", at the left next to the heading, like "+ Note" in Notes.
- Plugin cards on the phone have the same inner padding as the app's cards.

## 0.154.42 - 2026-12-09

- On the phone every button and text field is now the same height, the one Notes' *+ Note* already had: the Day's add row, the editors, Settings, Reminders, Upcoming, sign-in, the chart switches in Tracker, and everything in Calories, water buttons included. No more giant buttons next to small ones.
- Charts no longer write over themselves: the goal, maintenance and what each colour means are listed in a small legend under the chart.
- A metric's ⋯ button stays in the top right corner of its card even when the figures wrap, and in Calories it looks the same as in Tracker.

## 0.154.41 - 2026-12-09

- Reminders: the focus rotation always asks which day to start from, even when each phrase lasts one week. Pick any day and the first phrase starts on that week's Monday (or on the 1st, for months), then the next ones follow in turn.

## 0.154.40 - 2026-12-09

- On the phone, every group of rows now has a line above the first row and below the last, not only between rows, so a group with a single row no longer looks like two stray lines. This applies to Settings and to Calories alike.
- Calories on the phone: *Copy from yesterday* is now a proper button.

## 0.154.39 - 2026-12-09

- Charts on the phone, in Tracker and in Calories, look as they did before: the Days / Weeks / Months switch with the range beside it, and the row to enter a metric's value right in the card. Their buttons and fields are now large enough to hit with a thumb.

## 0.154.38 - 2026-12-09

- Focus phrases can be moved up and down (↑ ↓ on each row, on the desktop and the phone). The rotations follow the list's order, so when each phrase lasts a few weeks from a set day, you choose which one comes first without deleting and re-adding them.
- By week of the month, each phrase is now its own week: the rows read Week 1 to Week 5, a fifth week with no fifth phrase shows no focus instead of going back to the first, and the list takes 5 phrases at most.
- The rotation is saved as soon as you change it; the Apply button is gone.
- The Days page shows the week's focus in its header, as the Dashboard does.

## 0.154.37 - 2026-12-09

- On the phone, a plugin's sheets and full-screen editors now cover the whole screen, the top bar and the tab bar included, like the app's own.
- Calories on the phone: *Get started* is a list of rows like Settings, the cards have the same padding and look as Tracker's, and the water buttons are easier to hit.

## 0.154.36 - 2026-12-09

- Calories on the phone is rebuilt from the app's own phone screens. The bar at the top switches between Dashboard, Library, Charts and Settings, like Lists and Checklists.
- Dashboard on the phone: the day header from the Day screen, the diary as a plain list under each meal, a tap on a row opens it full screen (delete is in there), and *Log food* sits at the bottom like the Day's add row, opening the search full screen. Weight, copying from yesterday and saving a meal as a set open in sheets.
- Library on the phone: search at the top, sets, dishes and foods as plain rows, and each opens full screen with its values as rows; leaving with unsaved changes asks first.
- Charts on the phone, in Tracker and in Calories: the period is one row that opens every range, and a value is entered through an add row that opens a sheet with the value, the day and Delete. Tapping a point on the chart opens that day.

## 0.154.35 - 2026-12-09

- Calories settings on the phone match the app's own: thin lines between the rows, the Save button placed as in the app's other screens, and a long press no longer selects text.

## 0.154.34 - 2026-12-09

- Calories on the phone: Settings looks and works like the app's own phone settings - one row per setting with its value on the right, a tap opens the usual values in a sheet from the bottom, and the goal is set on a screen of its own.
- Plugins on the phone: the back button closes an open sheet or screen inside a plugin before it leaves the plugin.

## 0.154.33 - 2026-12-09

- Plugins on the phone are laid out like the app's own phone screens: the same padding, the slightly heavier text and the same chart height as Tracker, so the charts in Calories and Tracker now look alike.
- Calories on the phone: *Log food* no longer runs off the diary card, long dish names wrap under the grams and kcal instead of being cut to a few letters, and the "−250" water button looks like a button.

## 0.154.32 - 2026-12-09

- Phone: pressing *More* in the tab bar while you are somewhere inside it (a plugin, Tracker, Settings) takes you back to the More menu.

## 0.154.31 - 2026-12-09

- Phone: plugins, first pass. *More > Plugins* switches the bundled plugins on or off on this phone, and each one switched on gets its own entry in More that opens its page. Their data is the same as on the desktop, since it lives in the vault. The plugin pages are still laid out for a wide screen.

## 0.154.30 - 2026-12-09

- Schedules look and work the same everywhere (recurring rules and day reminders, desktop and phone). They read as one sentence: *Repeat weekly, every 2 weeks*, the weekdays as seven chips (*Weekdays*, *Weekend* and *Every day* only set the chips), monthly on a date or on the 1st/2nd/3rd/4th/last weekday, and *counting from* a date when it skips weeks or months. Under it the app says what you set in words and the next three days it falls on, so a wrong choice shows before you save. Cron sits behind *Advanced*.
- Day reminders can fall on any days you pick (only Wednesdays, Tuesday and Thursday), on a weekday of the month, or every 2nd week. Existing reminders keep working; opening one shows its days as chips, and saving it stores the new form (`schedule:` in `day-reminders.yml`).
- Recurring rules in the list say when they fire in words (*Weekly on Mon, Wed*) instead of the cron; the cron is in the tooltip.
- *Weekly focus* is called *Focus* now, since a phrase can last a week, several weeks, a month or follow the week of the month. The file stays `weekly-focus.yml`.

## 0.154.29 - 2026-12-09

- Reminders: the *Weekly focus* tab has a rotation setting. A phrase can last N weeks or N months counted from a date, or the focus can follow the week of the month: the 1st week of every month shows the 1st phrase, the 2nd week the 2nd, and so on. The phone has the same setting. In `weekly-focus.yml`: `every: 2w` / `3m`, `from: YYYY-MM-DD`, `rotation: week_of_month`. The default (one phrase per week, in order) is unchanged.
- The schedule builder is now one component everywhere: the phone's recurring rules got the full Simple builder (weekly, monthly on a date, monthly on a weekday, only every N weeks or months) instead of a bare cron field, and the focus rotation uses the same every-N control.

## 0.154.28 - 2026-12-09

- Calories: a dish in the diary shows the weight of its ingredients together in the weight column, like a single food does; pressing it opens the ingredients.

## 0.154.27 - 2026-12-09

- Calories: the dish editor's search finds your own dishes and sets too, not only foods, so a salad can be an ingredient of a whole lunch. Its numbers are copied in per 100 g of what it weighs (a later change to the salad does not reach the lunch); the grams start at one portion when the salad says how many it makes.

## 0.154.26 - 2026-12-09

- Calories: in the dish editor the "Add a tag" field stays at the left however many tags a dish has. Tags that came with a pasted JSON dish stay on the dish and no longer fill the tag suggestions.
- Calories: a dish can say how many portions it makes (`portions` in JSON, or "Makes" in the editor); choosing it to log then shows "1 portion ≈ N g".
- Calories: the JSON templates are marked as examples with made-up values, and every field says `// required` or `// optional`. `// notes` are accepted in pasted JSON, so a template can be used as it is.

## 0.154.25 - 2026-12-09

- Lists: closing a task in a list now closes its subtasks that are still open (a postponed or waiting one stays as it is). Unchecking the task, or ticking a subtask, moves nothing; checklists keep their own two-way ticking.

## 0.154.24 - 2026-12-09

- Recurring: a rule can repeat on a weekday of the month ("first Monday", "1st and 3rd Friday", "last Friday") and skip periods: only every 2nd, 3rd... week or month, counted from a date you pick. The Simple builder has a new *Monthly, on a weekday* mode and an *Only every N weeks / months* row; the phone form has the same row next to its cron field. In `recurring.yml` these are `every: 2w` / `3m` and `from: YYYY-MM-DD`.

## 0.154.23 - 2026-12-08

- Calories: logging a dish asks one thing, the grams you ate. The pot's weight is gone from the log row and from the wording everywhere: a dish keeps the weight of the whole finished thing, its calories are per 100 g of that, and a portion is the grams you type.
- Calories: a dish pasted as JSON is a ready dish by default: name, grams (the weight the numbers are for), kcal, protein, fat, carbs, and optionally meal and tags. It is one entry that is logged by grams, and nothing is added to the food base. A dish from ingredients (items) weighs the sum of them unless `cooked` says otherwise, and keeps its ingredients inside itself. Both templates are shown with Copy.

## 0.154.22 - 2026-12-08

- Tracker: a metric can be drawn as columns instead of a line. *Chart* in the metric's ⋯ form (or `chart: bars` in `metrics.yml`) switches it; columns stand on zero, one per day, week or month. A new metric gets it at creation like any other setting.
- Calories: calories are no longer a metric in the Tracker. The calorie chart reads the diary again and keeps its goal and look in the plugin; the goal still goes to Settings. A Calories metric made by the previous version is not removed automatically: delete it in the Tracker (⋯ > Remove metric). Weight stays a Tracker metric.

## 0.154.21 - 2026-12-08

- Calories: the Charts tab shows the Tracker's own metric cards for Calories and Weight. The goal is set on the card (the ⋯ form is the Tracker's, minus Remove metric), a weigh-in has its date-and-value row, and the weight keeps its 7-day mean, pace and the day the goal is reached. Calories are columns, one a day, tinted by how the day went, with maintenance as a line; they fill in from the diary. The BMI is its own block under the weight.
- Calories: weight and the day's calories now live in the Tracker as metrics named Weight and Calories (added the first time, a metric you already have is kept), so the weight is the same in both places. The old weight history is carried over. A goal changed on a card or in Settings goes to the other.
- Calories: Library > Add > Set or dish takes a whole dish as JSON too (Paste JSON): its ingredients as foods you have, by name, or new ones in full, and optionally meal, tags and the pot's weight; a dish given only by its totals becomes a dish of one entry. The format and a copyable template are shown.
- Plugins: a new `metrics` permission and `hypomnema.metrics` for a plugin page (it can add and change a metric, never remove one), a metric card and columns in the shared chart (see PLUGINS.md).

## 0.154.20 - 2026-12-08

- Calories: press a food or dish on the Dashboard (or its pencil) to edit it: change the grams of any ingredient, take one out, and mark the meal with Breakfast, Lunch, Dinner or Snack buttons. Only that entry of the day changes; the food or the Library recipe it came from stays as it was. The edit and delete buttons of a row are always shown.
- Calories: a new food's numbers are a list (name, field, unit) instead of a row of fields. Pasting a food as JSON is now a mode of Library > Add > Food, with the format shown, a template to Copy and a button to put it into the field; the separate menu item is gone.
- Calories: the Library keeps the page still and scrolls only its list.

## 0.154.19 - 2026-12-08

- Calories: the Charts tab opens again; the shared chart failed to load inside the plugin page.

## 0.154.18 - 2026-12-08

- Calories: the charts are now the Tracker's metric charts, one shared piece of code. Calories are a line with the goal and maintenance as dashed lines and each point tinted by how the day went; weight shows the 7-day mean over the daily dots, the pace per week and the day the target is reached, with the same date-and-value form for a weigh-in (Add, Replace, delete) and a click on the chart filling it. Days, Weeks and Months with the same ranges as the Tracker.
- Plugins can use the same chart: `/_sdk/chart.js` (see PLUGINS.md).

## 0.154.17 - 2026-12-08

- Calories: Log food opens with your last three tags and last five logged dishes as chips (nothing is offered until there are some). A tag chip shows everything with that tag.
- Calories: a dish added to the day can be edited right there. Unfold it to change the grams of any ingredient or delete one; the calories and macros follow. The recipe in the Library stays as it was; to change that, edit it there. A food or a dish can be moved to another meal (⋯ > Move to Breakfast, and so on), which also moves it between the day parts.

## 0.154.16 - 2026-12-08

- Calories: a whole food or dish can be added by pasting JSON, without assembling it from ingredients. Library > Add > Food from JSON takes one object or a list: name, kcal, protein, fat and carbs, optionally fiber, sugar, salt, and grams (the weight the numbers are given for, 100 if left out). A dish given for 350 g is stored per 100 g with 350 g as its usual portion.

## 0.154.15 - 2026-12-07

- A task you checked off on one device no longer comes back open the next morning because the other device, not yet synced, moved its old copy to today. Moving overdue tasks to today no longer counts as an edit when the two devices' changes are merged, so the check-off wins.
- A list task with a date keeps showing the day it was planned for after it becomes overdue, instead of today's date. Taking the star off a dated list task puts it back on its own day rather than removing the date. Applies to tasks dated from this version on, and to dated tasks that were not yet overdue.

## 0.154.14 - 2026-12-06

- Calories plugin: the "mine", "set" and "recipe" tags are gone from the search and the Library. A set or dish can carry tags of your own instead: type one under its name and press Enter, and the last five tags you used are offered as chips to add with a press. Tags show after the name, and searching for a tag finds what carries it. The Library's top group is called Yours.

## 0.154.13 - 2026-12-06

- Calories plugin: Log food on the Dashboard now finds your sets and the recipes as well as foods. Each match says what pressing it will do: a set is logged at once, a recipe asks what you weighed on your plate and the pot's weight (a new batch of your own recipe remembers its pot for next time), a food asks its grams. Your own things carry a "mine" tag, sets and recipes are tagged as such, and what you log often comes first. Every add can be undone from the toast. Over each meal in Eaten, "Save as set" turns what you ate into a set. When a search finds nothing, "Create food" opens a new food with that name, and once saved it comes back ready to log.
- Calories plugin: Presets is now Library, and nothing is logged from it any more. Your own sets, dishes and foods are on top, with the built-in dishes and the food base folded below; a row opens when pressed. One search covers all of them. A new set or dish is one form with "Cooked as a whole" to tick for a pot dish. A built-in dish can be copied to yours, and hidden built-ins can be shown again.

## 0.154.12 - 2026-12-06

- Calories plugin, Dashboard: the ring now says how many calories are left (or over) instead of repeating the percent. Bars are blue while filling, green once a target is reached and amber or red past it. Every figure reads "eaten / target". Water has its own row with +150 / +250 / +330 / +500 beside its bar, and the weight line is pressed to log or change the day's weight, so the three big buttons are gone. Log food and Copy from yesterday sit in the Eaten header, and the search opens right there. In the list the delete cross shows only on the row under the pointer, and the totals line is gone (the header has the day's total).
- Calories plugin, Presets: Dishes and Custom are renamed Recipes and Sets. Each row's Log is a plain button now (the one blue button is Add), the ⋯ menu is an icon, and the editor's food list shows only once you type.
- Calories plugin, Charts: each chart opens with its key figures (days logged, average, within goal; latest weight, trend, target). A single weigh-in no longer draws an empty chart. BMI is a row in the Weight card, and only your own band is coloured.
- Calories plugin, Settings: Daily goal shows the goal as figures with a Change goal button. Changing it switches between Work it out and Type the numbers, and related fields share a row.
- Plugins: the SDK has the app's icons (/_sdk/icons.js) and shared ghost and icon buttons, list rows, menus, headings and figures. Toasts sit at the bottom right like the app's own.
## 0.154.11 - 2026-12-06

- Calories plugin: the Eaten block looks like a day column in Days: a grey plate with a header, and each meal named once in the accent colour over its rows. Log food is green and Log water is blue. Charts has one period switch on top for both charts, in the same segmented form as Metrics, more room around the axis text, and BMI as a number over its four bands with a mark where you stand. Presets switches Dishes / Custom / Foods with the same segmented switch. Plugin Settings follow the app's Settings: groups under a ruled heading, closed until you press Customize, open by themselves when a value differs from its default, with reset.
## 0.154.10 - 2026-12-05

- Calories plugin: the Eaten list on the Dashboard is just a list now: the meals have no fold marks and no buttons of their own. Copying from yesterday moved into one "Copy from yesterday" menu at the right end of the day bar (the whole day, or one meal).
## 0.154.9 - 2026-12-05

- Calories plugin: the Dashboard's top block is laid out as in Diaita: the calories, then fiber / sugar / salt, then the weight on the left and a round progress with the percent on the right; then, with air between them, the morning / day / evening budgets, the coach's line, and the protein, fat, carbs and water bars. Below it sit three buttons, Log weight, Log water and Log food, each opening its small panel under them.
## 0.154.8 - 2026-12-05

- Calories plugin: Settings is laid out like the app's own Settings: groups under a ruled heading (Work out my goal, Type the numbers yourself, Coach, Day parts, Limits, Water and body), and one setting per block with its name, a hint and the field under it, instead of fields in rows. Typing the numbers yourself is folded away until you ask for it.
## 0.154.7 - 2026-12-05

- Calories plugin: adding food is behind a "+ Add food" button in the Eaten block instead of an always-open search with a long list; it opens a search (also with the / key), shows your most-eaten foods as small chips until you type, lists at most a few matches at a time and closes with Done or Esc. The "Copy from yesterday" buttons are drawn as buttons, and each meal in the diary has the app's zone plate: bold name and count, a rule, a fold mark.
## 0.154.6 - 2026-12-05

- Calories plugin: its tab row now sits where Upcoming's and Reminders' do (the plugin page no longer adds its own 16 px) and uses their tab size and weight; the day bar is the Journal's (small ‹ › arrows, the date picker, then the day's name, "Back to today"); blocks lie on the grey plate the rest of the app uses, the diary included, with row lines like the other lists.

## 0.154.5 - 2026-12-05

- Calories plugin, redrawn in Hypomnema's own style and palette: the day bar has the app's ‹ › arrows, a date picker, Today and the ← → keys; the Dashboard is a summary (calories, the three day-part budgets, protein/fat/carbs and water bars, weight typed right in the card, water buttons on its row) with a get-started checklist, one always-open "Add food" card (press / to search, add several in a row) and a quieter diary (click an amount to change it, groups fold open, a muted delete). Presets are a compact list with the main action and a "…" menu, the editor shows its total on top, lists ingredients in a table and asks before throwing changes away. Settings has the goal worked out or typed in, the coach, day parts with a preview, limits and water. Charts have round axes, labels that no longer collide, and an empty axis when nothing is logged. Green is now the app's "done" green, water the app's blue, overshoots its warn and danger colors.
- Plugins can use `--hy-info` (blue), `--hy-done` (the green of finished things) and `--hy-fill-mix`; `/_sdk/base.css` follows the app's filled-button shade.

## 0.154.4 - 2026-12-05

- Calories plugin: the goal and preferences moved off the Dashboard onto a fourth tab, Settings, next to Dashboard, Presets and Charts.

## 0.154.3 - 2026-12-05

- The Calories plugin is rebuilt around three sections, taken from the Diaita app and drawn in Hypomnema's own style (a centered column like the Tracker, the app's buttons and fields). Dashboard: the day's calories against your goal, the morning/day/evening budgets (what is left of a finished part moves to the next), protein/fat/carbs and water bars, fiber/sugar/salt, weight, a coach line (off, gentle, snarky or brutal; English and Russian), and the day's diary grouped by meal, with undo and copying from yesterday. A goal can be worked out from your body stats and plan, or typed in. Presets: about forty ready dishes (log what you weighed on the plate), your own presets, and a base of about 370 foods you can edit. Charts: calories per day against the goal and maintenance lines for 7 days to a year, and the weight line with its weekly trend, the date it reaches the target and BMI. Data from the earlier version is still read. Desktop only.
- Plugins can load `/_sdk/base.css` to get the app's buttons, fields, tabs and cards at the app's sizes.

## 0.154.2 - 2026-12-05

- Calories plugin: foods now carry protein, fat and carbs per 100 g (the starting base has them, and a day shows its totals under the calorie sum). What you eat goes into Breakfast, Lunch, Dinner or Snack, chosen above the food search (it starts on the one that fits the time of day), and the day lists each meal with its own subtotal. A food in the base can be edited in place, the amount of a logged item can be changed right in the list, and a list of foods pasted as `name; kcal; protein; fat; carbs; portion` lines can be imported at once. Days logged by the first version still show, under Other.

## 0.154.1 - 2026-12-05

- A Calories plugin (Settings > Plugins, desktop), an early version. It comes with a starting base of about fifty common foods, with their calories per 100 g, that you can add to and trim. Pick a food, set the grams and add it: the day shows its total against a daily limit you set, what was eaten, and a chart of the last 30 days with the limit marked and over-limit days in a warning color; a click on a bar opens that day. It keeps its data as plain files in the vault (`.hypomnema/plugins-data/calories/`), so it syncs. Not here yet: editing a food in place, meals, protein/fat/carbs and importing a list.

## 0.154.0 - 2026-12-05

- Plugins on the desktop: small pages that ship with the app and add one page each to the left bar, for things that should not be part of the app itself. Settings has a new Plugins tab that lists them with a switch for each; a plugin is off until you turn it on, the choice is this device's, and a plugin that is on moves and hides in the left bar like any other page. A plugin runs in a sandbox: it sees nothing of the app but its own colors and a folder of its own in the vault, where it keeps plain files that sync with the rest. This build carries one small example plugin, a note pad; how to write another is in docs/general/PLUGINS.md.

## 0.153.3 - 2026-12-01

- Maximizing the desktop window no longer leaves the whole app shifted up under the title bar, the rail's top buttons cut off and an empty band along the bottom. In a window short enough to fold the rail's labels away, the hidden labels made the page itself taller than the window, and the window could end up scrolled; now the page has nothing to scroll.

## 0.153.2 - 2026-11-29

- The `cookie` library behind the app shell is updated for a published advisory (RUSTSEC-2026-0594). Hypomnema never forks, so it was not affected; the update keeps the dependency audit clean.
- An overdue or priority task's title on the desktop card is its own element again, so screen readers and the app's tests find it apart from the marks in front of it.

## 0.153.1 - 2026-11-28

- Section cards in the day column, the lists' hidden checked items and the Notes tree width no longer go back to their defaults after an update: the desktop now keeps them in a file of its own instead of the window's storage, which the updater could lose. A choice made before this version carries over on first start.

## 0.153.0 - 2026-11-27

- Phone: the journal's list of entries (the menu button left of the date) now folds into years and months like the desktop's, with the current month and the shown entry's month open and the rest folded, so it no longer runs off the screen. Above them sit the entries written on this day in earlier years.

## 0.152.1 - 2026-11-26

- Settings: the checkboxes along the left edge are no longer cut off.

## 0.152.0 - 2026-11-26

- Desktop: the days can now look like the phone's Day screen, each section a card with its coloured line down the side. Turn it on under Settings > Tasks > Section cards on the days; plates and stripes stay the default. The setting is kept on each computer.
- The gap under the last section card, on the phone's Day screen and in an open list, now matches the gap above the first one instead of being twice as wide.

## 0.151.4 - 2026-11-26

- On the phone the coloured section line is now the only look: the Colour stripe choice is gone from Settings > Tasks, and rows that do not match their section's colour keep their short bar beside the checkbox.

## 0.151.3 - 2026-11-26

- On the phone the section line now runs right along the card's left edge, and the section name, checkboxes and category names sit where they do in a card without a line, so coloured and uncoloured sections line up instead of the coloured ones' checkboxes sitting further right.

## 0.151.2 - 2026-11-26

- Mobile, Section line stripe: the line is a third thinner, and the checkboxes, task titles and category names beside it move right along with the section name, so nothing crowds the line.

## 0.151.1 - 2026-11-26

- Mobile, Section line stripe: it now works inside an open list too, in the list's colour; tasks in Priority, Postponed, Done, waiting, Done and Dropped take that section's colour instead of keeping their own short bars; and the line runs the whole card, as far from the top as from the bottom, with the section name moved a little right to make room.

## 0.151.0 - 2026-11-26

- Mobile: a task's colour stripe no longer runs the full height of its row. Two looks to try, under Settings > Tasks > Colour stripe: Short - a small bar beside the checkbox, as on the desktop - or Section line - one unbroken line down a coloured section such as Daily, with short bars where a task's colour differs. One of the two will stay.

## 0.150.1 - 2026-11-26

- Mobile: one text size everywhere - the size of the tasks on Day. Notes (the list and the note itself), the Journal and its entry list, More, Settings, search results, Upcoming, the calendar and the weekly review were a size larger before. Rows in the notes, journal, More and Lists lists are also tighter, so more fits on the screen. The calendar's add field matches the Day one.

## 0.150.0 - 2026-11-26

- Checklists: "Hide checked items" now hides ticked subtasks as well, not only ticked items, on both desktop and phone. A subtask you just ticked lingers for a moment first, like an item does, so a mis-tap can be undone.

## 0.149.0 - 2026-11-26

- Mobile Lists: a task with a set date now shows its date chip on the list's card in the overview as well, not only once you open the list.

## 0.148.4 - 2026-11-26

- Mobile Day, Lists and an open list: the "New task" / "New list" field and its Add button are smaller, in the same type size as the tasks on Day, so they no longer outweigh the rest of the screen.

## 0.148.3 - 2026-11-26

- Mobile: the line under the top bar now sits at the same height on every screen - Day, Lists, Journal, Notes, More and its screens, search, settings and the task editor - instead of jumping a few pixels as you switch tabs.

## 0.148.2 - 2026-11-26

- Mobile Day and an open list: a folded section card (Done, Dropped and the like) now has as much room under its name as above it, instead of looking pushed to the bottom.

## 0.148.1 - 2026-11-26

- Mobile Day and an open list: the side scrubber now reads like the one on Lists - each section card is a dash, in the section's colour, and its tasks are small grey dots under it. Before, sections showed as group triangles and tasks as dashes.

## 0.148.0 - 2026-11-26

- Mobile Day: each section - General, Daily, Exact date, Postponed, Done and the rest - is now a rounded card like the Lists cards, headed by a coloured dot, its name and its count, with thin lines between the tasks. Task text is a little smaller and the "⋯" buttons quieter, so the day reads calmer. An open list looks the same.
- Mobile Day and an open list: the Lists side scrubber - a triangle per section, a dash per task, the blue window where you are - appears when the day is longer than the screen; drag along it to scroll.
- Mobile: a date chip in a task's title is now exactly as tall as the priority and overdue marks next to it, instead of looking lower.

## 0.147.4 - 2026-11-25

- Lists: a done task that has an exact date now leaves its list at the next day's rollover like every other done list task. Before, it stayed in the list as done indefinitely.

## 0.147.3 - 2026-11-25

- Mobile: the new-task fields and button bars along the bottom of Day, an open list, a group, Calendar, Notes and a vault folder, and Upcoming's Add button, now keep the same 8px spacing as the Lists tab, so the field sits at the same place on every screen.

## 0.147.2 - 2026-11-25

- Mobile lists: Go to… no longer pops the keyboard up; tap the search field to type.
- Mobile lists: cards show tasks of every status - postponed, waiting, done and dropped after the open ones, in the same order as inside the list - each marked by its icon in the box rather than a section plate.
- Mobile lists: on cards the checkbox, the text and the priority star line up on one middle.

## 0.147.1 - 2026-11-25

- Phone: the bottom tab bar is slimmer, with the same space over the icons as under the labels.
- Phone, Lists: spacing lined up across the tab - cards keep the same gap to both screen edges when there is no scrubber, have even padding inside, and a group's header starts and ends where the cards' names and counts do.

## 0.147.0 - 2026-11-25

- Mobile lists: lists are always shown as cards. The Rows view and the Rows / Cards buttons are gone. Go to… stays on the bottom row next to List / Group.

## 0.146.1 - 2026-11-25

- Mobile lists, cards view: the side scrubber is narrower, so its marks have the same gap on the left and the right, and the cards are wider by the same amount. The marks also stay 8px clear of the bars above and below, so the first list's mark no longer sits right against the top.

## 0.146.0 - 2026-11-25

- Mobile lists: the Rows, Cards and Go to… buttons have moved to the bottom, on the same row as List / Group, so all the buttons are in one place. That frees a row at the top for the lists.
- Mobile lists, cards view: even spacing all round. There is the same gap above the first list as below the last one. The gap from the left edge of the screen matches the gap between the cards and the side scrubber, and also the gap from the scrubber's sub-list marks to the right edge. The bottom panel has equal gaps between its buttons, the name field and the tab bar.
- Mobile lists, cards view: in the side scrubber, a group's triangle now sits at the height of its header and no longer pokes out above the scrubber.

## 0.145.5 - 2026-11-25

- Mobile lists, cards view: in the side scrubber, group triangles now start at the same edge as the lists outside groups, so it is clear they sit on the same level. The line running down from a group is fainter than the list marks: it shows which group a list belongs to without catching the eye.

## 0.145.4 - 2026-11-25

- Mobile lists, cards view: the side scrubber now draws the lists as a tree. Each open group has a line running down from its triangle, and each of its lists branches off that line, so you can see which group a list belongs to. Lists outside groups are loose dashes. A folded group shows ▶ and has no line.

## 0.145.3 - 2026-11-25

The Cards view's scrubber has its blue window back, the stretch of the page on screen, now narrow enough to stay off the cards, with the triangles and dashes drawn closer to the right edge. A group's triangle no longer slides down the strip while you scroll through that group: it stays where the group starts.

## 0.145.2 - 2026-11-24

The Cards view's side scrubber is narrower and no longer reaches over the cards, its moving thumb is gone, and every list gets a dash of the same length: only the indent shows whether it sits in a group. Dragging a finger along the strip still scrolls the page.

## 0.145.1 - 2026-11-24

The Cards view's scrubber drops the bubble and shows the hierarchy instead: a triangle marks each group and a dash each list, the lists of a group indented under it, all placed where they lie on the page. The thumb is now the stretch of the page you are looking at, so you see which lists it covers; dragging it centres it on your finger.

## 0.145.0 - 2026-11-24

Test build, three ways to find your way through the phone's lists. The Cards view's side marks are replaced by a scrubber: drag the thumb at the right edge and the page scrolls with your finger, while a bubble names the list under it; small ticks mark where each group starts. A group's header now sticks to the top while you scroll through its lists. And a "Go to..." button next to the view switch opens a search sheet: type a few letters of a list's name and tap it to open it (it works in Rows too).

## 0.144.0 - 2026-11-24

Test build: the phone's Cards view has side contents along the right edge, one mark per group (its colour dot, or its first letter). The mark of the group you are scrolling through is lit, and a tap on a mark jumps to that group. It shows when there are two or more groups.

## 0.143.1 - 2026-11-24

On the phone, starred lists now lead the Lists and Checklists pages above the groups, as on the desktop, instead of sitting among the alphabetical rest. The cards view is one column only (2 cols is gone), and its groups open by default: they keep their own folds, so groups folded on the rows no longer arrive folded there.

## 0.143.0 - 2026-11-24

Test build: on the phone, the Lists and Checklists tabs have a view switch under them: Rows (the index as before), Cards or 2 cols. In the card views every list is a card with its name, its count and its first tasks, the rest cut off as "+N more", so the whole page can be scrolled through the contents of all lists at once. A card only previews: a tap opens the list. Groups stay as headers over their lists and fold as before.

## 0.142.12 - 2026-11-24

Fix: starring a recurring or scheduled task no longer shows it in its list or makes its `{Category}` list appear in the panel. Such a task keeps its place on its day with the star mark; only a starred manual list task still shows in both its list and today's column. The same holds on the phone, in the list picker and in the home-screen list widget.

## 0.142.11 - 2026-11-24

On the desktop, the priority and overdue marks on a task card have a small gap between them, instead of touching.

## 0.142.10 - 2026-11-24

On the desktop, the title line of a task card is one whole line high, and the priority and overdue marks sit centred on it, level with the status box and the text, where they used to ride a little high. A task with a priority shows its star mark in every list and column, including the Priority section, and clicking it lifts the priority; the star at the right edge now only pins a priority to a task that has none.

## 0.142.9 - 2026-11-24

On the desktop, the priority and overdue marks on a task card now sit after the dates and the weekday marker, in the title line, with the priority mark first, as on the phone. Their icons have a heavier line, so they read more clearly at the card's small size.

## 0.142.8 - 2026-11-24

On the desktop, the priority and overdue marks on a task card now stand before the title, the way they do on the phone, instead of at the right-hand edge. A priority mark still lifts the priority when clicked, in the list view.

## 0.142.7 - 2026-11-24

On the desktop, the priority and overdue marks on a task card are now square outline chips with a star and an alarm clock inside, the same size as the status box, in place of the words. A narrow card keeps the alarm clock instead of shrinking it to an exclamation mark.

## 0.142.6 - 2026-11-24

On the phone, the priority and overdue marks before the title are now only the square outline chips, with a star and an alarm clock inside, and the star and alarm clock glyphs that stood before them are gone. Priority and overdue tasks keep their marks for screen readers.

## 0.142.5 - 2026-11-24

Test build: on the phone, the checkbox, the list and category chips, the date chips and the priority and overdue squares now share one size and sit on the same centre line of the title, instead of each lining up by its own rule.

## 0.142.4 - 2026-11-24

Test build: on the phone, the priority and overdue marks before the title are square chips at the size of the text, each holding an outline icon (a star and an alarm clock) instead of a word, so they can be compared with the earlier versions on a device.

## 0.142.3 - 2026-11-24

Test build: on the phone, the priority and overdue chips before the title are a size larger and sit centred on the line of text, instead of lining up with its baseline.

## 0.142.2 - 2026-11-24

Test build: on the phone, the star and the alarm clock are back before the title, and the priority and overdue chips sit right beside them, so all four marks can be compared on a device.

## 0.142.1 - 2026-11-23

Test build: on the phone, the priority and overdue marks are small chips before the title again, in place of the star and the alarm clock, so the two can be compared on a device.

## 0.142.0 - 2026-11-23

On the phone, a priority task shows its star before the title on every row, as an overdue task shows its alarm clock, and the badge column on the right is gone, so titles get the full width. A habit rate or tracker value now sits in a small line under the title, and only on the rows that have one.

## 0.141.0 - 2026-11-23

On the phone, an overdue task is marked with an alarm-clock glyph before its title, the way a priority task has its star, instead of an "Overdue" chip in the right-hand column. The word is still there for screen readers.

## 0.140.0 - 2026-11-23

On the phone, a task row changes state only when you tap its checkbox, a box with a little margin around it for thick fingers. Tapping anywhere else on the row opens the task's editor, and "..." still opens the actions sheet. The "more" control under a cut title is gone: open the task to read all of it. The title box in the editor grows with the text up to half the screen and scrolls beyond that.

## 0.139.5 - 2026-11-23

On the phone, a task title now stops at three lines with an ellipsis, and a "more" control under it opens the full text; the status tap on the title itself is unchanged. An Exact date task also keeps its title on the same line as the date chip, as on the desktop, instead of starting a new line after it.

## 0.139.4 - 2026-11-22

Security update: the `url` library is on 2.5.9, which fixes a stack overflow on a crafted URL nested many times (RUSTSEC-2026-0592). Third-party notices regenerated.

## 0.139.3 - 2026-11-22

Dependency updates Dependabot proposed (#23, #24, #25, #27, #28): zustand 5.1.0, `@tailwindcss/postcss` 4.3.5, postcss 8.5.32, typescript-eslint 8.72.1 and `taiki-e/install-action` 2.90.3 in CI; third-party notices regenerated. ESLint stays at 9: version 10 (#26) is not supported by `eslint-plugin-jsx-a11y` yet. Nothing changes in how the app looks or behaves.

## 0.139.2 - 2026-11-22

- Sheets that slide up on the phone (Jump to, a task's actions, settings choices) are square across the full width and no longer show a grab bar, which suggested they could be dragged down. Tap outside the sheet or use back to close it, as before.

## 0.139.1 - 2026-11-22

- On the phone the Tracker scrolls when you drag across a metric's chart; before, only the narrow margin beside the cards scrolled. Tapping a point still picks it.
- In the Tracker's Jump to sheet, Metrics and Habits read as the headings they are: as large as the entries, with the entries indented under them and a line between the groups.

## 0.139.0 - 2026-11-22

- On the phone the Tracker's index is a button in the screen's header once there are three or more metrics: it opens a sheet listing every metric and the two habit blocks, with the one you are at lit, and a tap scrolls straight to it.

## 0.138.0 - 2026-11-22

- The Tracker gets an index on the right once it holds three or more metrics, like the one on Lists: it names every metric and the two habit blocks, a click scrolls to that card and briefly outlines it, and the entry for the part of the page you are reading stays lit as you scroll. On narrower windows and on the phone it stays hidden.

## 0.137.1 - 2026-11-19

- A metric's entry row fits on one line on a phone: the date field is a fixed width, the value field takes the rest, and Delete is a small trash button. The row no longer shifts when a day with a value is picked.
- The Tracker's metric buttons come in two set widths, one for short labels and one for longer ones, instead of each button following its label.

## 0.137.0 - 2026-11-19

- The metric form is laid out one field per row, with room for every value and a short hint under the fields that need one; on a phone each label sits above its field.
- A new metric no longer asks for an id: it is made from the name ("Body weight" becomes body-weight, Cyrillic names are transliterated) and shown under the name field.
- A metric can have an optional description, any text, shown under its name on the Tracker.
- Save is the blue primary button and Remove metric is red, as elsewhere in the app.

## 0.136.0 - 2026-11-19

- A metric drawn as a 7-day mean now reads the same way in its header: it shows the mean instead of the last weigh-in, and instead of the change since yesterday's value it shows the pace per week, taken from the first to the last point of the line on the chart, so one swollen morning no longer turns the arrow. The pace appears once the line's ends are three days apart.
- With a goal set, the header also shows the day the metric reaches it at that pace, when it is heading there and gets there within two years.
- Metrics for numbers like counts still show their last value and the change since the one before.
- The day view offers the last 7 and 14 days too, and opens on the last 30 days.

## 0.135.0 - 2026-11-18

- A metric on the Tracker now has a ⋯ menu that opens its settings: name, unit, decimals, goal, which direction is better, how a week adds up, and whether the day view draws the values themselves or their 7-day mean. Remove metric takes it off the page and keeps its values.
- The day view draws the measured values by default. The 7-day mean is a per-metric choice for numbers that wobble day to day, like a body weight.
- The row of recent values under a chart is gone. Click a day on the chart to load it into the entry row, where it can be replaced or deleted.

## 0.134.1 - 2026-11-15

- Sync: a device still on a version before 0.134 keeps syncing with this one as long as no recurring rule has a history id. Once you give a rule an id, update the app on every device.

## 0.134.0 - 2026-11-15

- Tracker: completion history now survives deleting tasks. Done and dropped days stay counted after the task is deleted, whether you delete it yourself, clear done tasks, retention removes it, or a rule edit replaces it.
- Recurring rules can have a history id (in the rule editor, or `id:` in recurring.yml). With one, changing the rule's schedule or a task's text keeps its Tracker history on one row instead of starting a new one. Add the id before such a change, not in the same edit. Update the app on every device: older versions refuse the new task data.

## 0.133.0 - 2026-11-15

- Recurring tasks can ask for a number when you check them off: pick the metrics in the rule editor (Upcoming > Recurring), or add `metrics: [weight]` to the rule in recurring.yml. Checking such a task off - on a card, on the phone, in the task dialog or from Review - asks for the value and records it in the Tracker on the day the task was due, even if you close it a day late. Done without value checks it off anyway, and Cancel leaves it open. The value shows on the done task's card and can be added or corrected later in the task dialog. Checking off from the Android widget or the Markdown task files records no value.

## 0.132.0 - 2026-11-15

- Tracker: follow numbers over time - your weight, a follower count, anything you write down regularly. Add a metric from the Tracker (or in metrics.yml under Notes > Config), then enter a value for any day; entering the same day again replaces it. Each metric gets a chart by day, with a 7-day average line that smooths out daily ups and downs, or by week or month, where a week becomes its average, sum or last value as you chose. An optional goal shows as a dashed line, and the change since your previous value is colored by whether lower or higher is better. Values sync between your devices like your tasks do. Update the app on every device before you start entering values.

## 0.131.0 - 2026-11-15

- New Tracker section: how reliably you keep your recurring tasks, week by week or month by month. One chart for all of them together and a row per task, weakest first, each against your rate alert threshold. A week where nothing was due shows as empty rather than as a zero, and a missed week stands out on its own. Hidden by default on a new vault; turn it on under Settings > General > Left bar. On the phone it sits under More.

## 0.130.7 - 2026-11-15

- Settings > General > Left bar: Checklists is now named "Checklists", not "checklists".

## 0.130.6 - 2026-11-15

- Checklists: the task editor (phone and dialog) also lists ticked subtasks last, as the cards and rows do.

## 0.130.5 - 2026-11-15

- Checklists: a ticked item or subtask no longer goes under a Done plate - it sinks to the end of the list and stays there with its tick, until you uncheck it.

## 0.130.4 - 2026-11-14

- Lists dialog and mobile: tasks with subtasks get the same aligned counter and the "uncheck subtasks" reset (always available, not only after a check), as the task cards.

## 0.130.3 - 2026-11-14

- Task cards: the subtask expand arrow, the counter and the reset, priority and delete buttons now line up across rows, and the reset button is shown whenever a task has subtasks, not only after one is checked.
- A task can hold at most 99 subtasks; adding a hundredth shows an error instead.

## 0.130.2 - 2026-11-10

- Updated the built-in SQLite to 3.54.1, which fixes a security issue (CVE-2026-119375) where opening a crafted database file could expose stale memory.

## 0.130.1 - 2026-11-08

- Fixed the desktop app sometimes freezing on "Loading..." at launch (most often right after an update) and showing "Not Responding" until it was killed.

## 0.130.0 - 2026-11-08

- With alphabetical sorting on, the tasks of a list that have a date now come first, the nearest date on top, and the rest follow alphabetically.

## 0.129.0 - 2026-11-08

- A task's dialog gets a Delete checked button next to Subtasks: it removes every checked subtask of the task at once, leaving the open ones. Undo brings them back. On the phone it sits beside Uncheck all under the subtasks.

## 0.128.2 - 2026-11-08

- A group's settings now offer only the lists of the page they are opened from: todo lists on Lists and the dashboard, checklists on Checklists. To put a list into a group on the other page, switch its type in the list's settings first. Members of the other type are counted at the bottom of the dialog.

## 0.128.1 - 2026-11-08

Settings: a setting could jump back to an older value - "Day column sections" returned to "A section per cadence" - when another setting was changed later from a copy of the settings that had missed the newer change. A change now saves only the setting it touches, so the others keep whatever was saved last.

## 0.128.0 - 2026-11-08

Checklists have a page of their own: a new Checklists entry in the left bar, right under Lists. The Lists page and the dashboard's list panel now hold only todo lists, and the checklists - the things you pack or check again and again - live on Checklists, where "+ New checklist" makes one straight away. A group shows on each page with its own kind of list, and an empty group shows on both. Switching a list between todo list and checklist in its settings moves it to the other page. If you already reordered the left bar, Checklists still lands right under Lists, and it can be moved or hidden in Settings > General like any other page.

On the phone the Lists tab has a Lists | Checklists switch at the top, and the screen remembers which side you were on.

## 0.127.3 - 2026-11-08

Dependency updates. The app no longer carries the old zip library behind several security advisories, a critical one among them: the updater and the vault export both use zip 9 now. The Tauri dialog, notification and updater plugins, the CodeMirror editor and the Markdown preview are on their latest versions.

## 0.127.2 - 2026-11-07

Day columns grouped by category: the recurring tasks without a category, at the top of the Recurring section, have a muted "No category" header of their own, so they no longer look like a block that lost its label.

## 0.127.1 - 2026-11-07

Notes search shows where the match is. A result opens its note scrolled to the match, with the match selected: from the Notes sidebar, the search palette (Ctrl+K), a backlink under a note, and the phone's note search and global search. On the desktop the editor's search panel also opens on the query, with every occurrence highlighted, and Enter or F3 goes to the next one. In a long note that is where the search really pays off.

## 0.127.0 - 2026-11-07

Day columns can group by category instead of by cadence ("Day column sections" in Settings > Tasks on the desktop, "Day sections" on the phone). Exact date and General stay as they are, and every rule's task goes into one Recurring section, which sits where the first cadence sits in the section order. Inside it the tasks are grouped by category, and inside a category they run daily, weekly, monthly, then yearly. Each one has a [DAILY], [WEEKLY], [MONTHLY] or [YEARLY] badge before its weekday marker; a daily rule's [EVERYDAY] is left off, since [DAILY] already says so. The badges wear the cadence colors the sections' plates had; `cadence_badge_colors: false` in colors.yml makes them muted like the weekday marker. The setting is shared by your devices through cards.yml, and the home-screen widget lays the day out the same way.

Notes: saving a note quickly twice could stack a second "Created / Last edited" header on top of the first. It no longer does.

## 0.126.1 - 2026-11-01

Subtasks can be sorted alphabetically by title ("Sort subtasks alphabetically" in Settings > Tasks, on the desktop and the phone): timed subtasks still lead, and with the setting off they keep the order they were added in. It applies to the desktop card, the task dialog and the phone, and is shared by your devices through cards.yml.

Lists: a list file opened and saved in the Notes editor with "Created / Last edited" timestamps on got that header written into it, and the list's tasks stopped syncing from the file. The app's own files under `.hypomnema/` are no longer stamped, and a list file already stamped imports again; the next export writes it without the header.

## 0.126.0 - 2026-11-01

Checklists, for things you pack again and again: under a checklist's header a bar shows how much is ticked off with the count (2/3), an eye button hides what is already ticked - what is left to pack - and Uncheck all starts the round over; the Undo toast gives the ticks back, and with the toast turned off the app asks first. A checklist says so wherever its name is: a "Checklist" chip on the column and on the phone's list screen, the icon on the phone's lists, a group tile and the All lists index, and ticked/all instead of an open count on the phone's lists, a group tile and the home-screen widget. A new list is still a todo list; the type is switched in the list's settings. Inside a checklist a task with subtasks is their category: it is ticked when all of them are, and ticking or unticking it does the same to all of them. A checklist's ticked subtasks are no longer cleared overnight under "Clear done subtasks".

Subtasks: one task's subtasks start over on their own - the ↺ after a card's 2/3 on the desktop, Uncheck all under an open subtask list or Uncheck subtasks in the actions sheet on the phone - so one list holds several reusable sets (Grocery: drinks, food), with Undo. The folded Done plate under a task is tinted between the grey plate and the green Done section, and "Done subtasks sink to the bottom" (Settings > Tasks) is a setting.

A checked task can wait and move to its block together with the others every N minutes on the clock (10: at :00, :10, :20...) instead of a few seconds after its own click, so a column holds still while you work through it. Both timings are in Settings > Tasks on the desktop and the phone, and are shared by your devices through cards.yml; a seconds hold set before in app.yml is back at its default of 3.

Lists and groups: a right-click on a row of the All lists index opens that list's or group's settings, and a click on an empty group's row does too - on a flat panel an empty group could not be renamed or deleted before; the phone deletes an empty group right from its screen. A new list or group lands at the end of the panel (a new group used to land near the top), and a name starting with "~" sinks under all the others in any order, on the desktop, the phone and the widget.

Phone: the new-note and rename fields show the ".md" the name gets right after it. The journal, notes and the other text fields no longer underline spelling, whose suggestion popup opened over the keyboard and kept a word from being fixed by hand; the keyboard's own suggestions still work.

Windows: drag-and-drop in the Notes tree works in the installed app.

## 0.125.1 - 2026-10-26

Phone, Notes: a scroll thumb on the right edge shows where in a long note the screen is and can be dragged to jump; the folder, open note and scroll position are kept while you visit another tab and come back, for the session.

Phone, tasks: the "..." button opens a bottom sheet with one full-width row per action (Edit, Add subtask, Priority, Postpone, Drop, and Delete set apart) instead of a wrapped heap of buttons; Up, Down and Tomorrow are gone. A task with a Priority wears its star in front of the title, as in the desktop list widget, and the action is called Priority / Remove priority rather than Star.

Subtasks: an open task has an Add subtask field at the foot of its subtask list (on the phone also the Add subtask row of the actions sheet), where Enter adds one and keeps the field for the next, so no trip into Edit is needed; each subtask gets a delete button next to its postpone arrow, on the phone and on the desktop card, and a deleted subtask can be brought back from the toast.

## 0.125.0 - 2026-10-25

The Android app is released: every release now carries `Hypomnema_<version>_arm64.apk` next to the Windows installer, built, signed and attested by the same workflow from the same tagged commit. It is signed with the project's new Android key (SHA-256 in the README), so an APK built locally before this version cannot be updated by it: export the vault or let it sync to Drive, uninstall, then install the release APK. It does not update itself yet; install the next release's APK over it.

Phone, Notes: the vault's files and the config files sit under two folding plates, Vault notes open and Config folded by default. A note or config file opens in a reading view coloured like the desktop editor - Markdown headings, emphasis, links and code, YAML keys, strings and comments - where a tap on a `[[wiki link]]` or a web link follows it; Edit still brings up the plain text field the keyboard works best with. Rename, Move, Links (what points here) and Trash are one row of icon buttons under the note instead of four lines of text.

## 0.124.9 - 2026-10-23

Vite 8 (#2) together with `@vitejs/plugin-react` 6, which Vite 8 needs (plugin-react 4 stops at Vite 7, 6 starts at 8, so the two move in one step). The bundler underneath is now Rolldown: the production build takes under a second instead of about four, with the same code and CodeMirror chunks, and every screen of the visual tests renders pixel for pixel as it did with Vite 6.

## 0.124.8 - 2026-10-23

`eslint-plugin-react-hooks` 7 (#4). Since version 6 its recommended set also carries the React Compiler rules; the app does not use the compiler, so the lint config names the two classic rules (rules-of-hooks, exhaustive-deps) instead of taking the whole set. A development-only change: the app is the same.

## 0.124.7 - 2026-10-23

Dependency updates Dependabot proposed (#1, #3, #5): the Tauri JavaScript side (api 2.12.4, CLI 2.12.3, the dialog, notification, opener and updater plugins) together with the matching Rust crates (tauri 2.12.5, tauri-plugin-notification 2.7.0, tauri-plugin-updater 2.14.0), yaml 2.9.1 and jsdom 30.1.3; third-party notices regenerated. Nothing changes in how the app looks or behaves.

## 0.124.6 - 2026-10-23

Updates are signed with a new key, the one the release builds will use. An install built locally before this version expects the old key and will not accept an update from a release: install the first release by hand once, and it updates itself from then on.

## 0.124.5 - 2026-10-23

Security: the TLS certificate check behind Google sign-in, Drive sync and the update check no longer trusts the distrusted emSign intermediates, whose private keys are now public (RUSTSEC-2026-0381, RUSTSEC-2026-0382). The bundled root certificates drop the emSign root. Nothing changes in how the app looks or behaves.

## 0.124.4 - 2026-10-23

Light theme: the neutral section plate (General and other sections without a color of their own) is solid and a shade darker, instead of nearly vanishing into the column. It follows a line color set in Settings > Appearance. The dark theme keeps its plate.

## 0.124.3 - 2026-10-23

Phone: text is heavier in both themes. Regular text was thin enough to strain the eyes, most of all as dark text on the light theme. Every weight steps up one (regular, medium, semibold and bold), so bold text still stands out from the rest by the same step. The desktop is unchanged.

## 0.124.2 - 2026-10-23

Light theme: the hairlines between task rows are a touch darker, so the rows part clearly on the light column fill. They follow a line color set in Settings > Appearance. The dark theme keeps its lines.

## 0.124.1 - 2026-10-22

Light theme: Priority is yellow instead of brown. The Priority label and the Priority section plate get a soft yellow fill with dark gold text, and the star is dark gold, so they still read at 4.5:1. Priority now has its own color instead of sharing the warning tone, so warnings and postponed marks keep theirs. The Android widget's star follows it. The exact-date red is less saturated. A colors.yml that still holds the old exact-date default takes the new one, and a color you picked yourself stays. The ‹ › period arrows (Dashboard, Days, Journal, Calendar, History, Review, the list pager and the phone's Calendar and Review) are now drawn chevrons that sit in the middle of their buttons instead of glyphs riding the font's baseline.

## 0.124.0 - 2026-10-22

The Journal's entry index folds months as well as years. A month is now a row like its year, with an arrow and its entry count, and each level sits indented under the one above: year, month, then the entries. Today's month and the open entry's month start unfolded, and opening an entry of a folded month unfolds it.

## 0.123.1 - 2026-10-22

A task card in a narrow list column no longer spills past the column's edge. When a dated task with the Overdue mark has little room, the date cuts off with an ellipsis (the full date is in the tooltip) and the hover buttons stay inside the card. In a card narrower than 17rem, Overdue shrinks to a short "!" while the card is hovered, which makes room for the buttons. A starred list task no longer gets the Overdue mark: its today-date comes from the star, not a due date it missed. This holds in the list and in the day column, and a mark already given is cleared on the next run. A list task with its own date still turns overdue.

## 0.123.0 - 2026-10-22

Phone Settings follow the Android settings pattern. Every setting is one full-width row with its current value or a switch on the right, and the whole row is the touch target. Choices and numbers open a sheet from the bottom with options; numbers offer the usual values plus Custom, so the keyboard only comes up for a value that isn't offered. The index is grouped into Sync, Preferences (Theme, Tasks, Notifications, Rules), Data (Backups & cleanup, Vault) and About. Settings has one header instead of two stacked back bars. The quick-capture list is picked from your lists, the day section order is rearranged in a sheet, and Rules gains the overnight cleanup of done list tasks.

## 0.122.0 - 2026-10-22

The phone gets a Settings > Tasks panel with the desktop's task card settings: category headers, weekday markers, the completion rate chip and its threshold, subtask order, both overdue marks, done display with the closed-section sort, day section order, daily tasks only on today and list sort. These settings now live in the synced `config/cards.yml`, so the phone and the desktop show tasks the same way. A new Sync task card settings switch in Sync, on both the phone and the desktop, turns this off per device: the device then keeps its own values in app.yml, and turning it back on takes the values the other devices have. Task rules in shared.yml still sync always. On first start an app.yml with non-default card settings writes them into cards.yml.

## 0.121.1 - 2026-10-22

Android widgets: a priority task now shows a star in the warn tone at the start of its text instead of an accent bar, and the bar is gone from priority rows that are done or waiting, where it sat after the status box.

## 0.121.0 - 2026-10-22

The light theme gets its own color scheme instead of borrowing the dark one's: colors.yml now holds a set of hexes per theme under `dark:` and `light:` (cadence and status colors, plates, chips, markers and the chrome overrides), while the switches and the contrast floor stay shared. The light defaults keep the dark set's hues at a lightness that reads on the light panels. An existing flat colors.yml becomes the `dark:` set on first open, so a scheme tuned on the dark theme no longer leaks into the light one on another device. Calendar dots now use the current theme's cadence colors instead of fixed Tailwind tones, which were too faint on the light panels; birthdays share the exact-date dot, as on the cards.

## 0.120.1 - 2026-10-22

About drops the plain-text "Support development" line from the legal notice: the Support us link above it opens the same Ko-fi page.

## 0.120.0 - 2026-10-22

About (desktop dialog and the phone's Settings > About) gets a Support us link next to Copy diagnostics and Report a problem; it opens the Ko-fi page in the browser.

## 0.119.4 - 2026-10-22

The Windows installer carries the Hypomnema icon instead of the stock NSIS one, a branded header and Welcome/Finish sidebar, the copyright line, and publisher, description and project links in Apps & features.

## 0.119.3 - 2026-10-22

A new install starts with the owner's layout: 2 days on the dashboard and 4 on the Days page, 3 list columns, both day grids on today only, a 79% dashboard split, the left bar ordered Dashboard / Days / Lists / ... / Knowledge base / Journal / History with Calendar, History and Review hidden.

## 0.119.2 - 2026-10-21

A new vault shows what the app does at first sight: the dashboard defaults to 3 days and 4 lists (Home, Work, Study, Health), the starter rules gain a weekly task for every weekday and more daily ones, and dated tasks sit on the first days.

## 0.119.1 - 2026-10-21

Signing out of Google on one device no longer signs the others out: sign-out only forgets this device's tokens and no longer revokes the grant at Google, which took the phone's sign-in down with the desktop's. Access can still be withdrawn from the Google account page; the privacy policy says so.

## 0.119.0 - 2026-10-21

Settings > Data: the Vault row has a Change button like the Notes folder's. It opens another vault folder after a confirmation (an empty folder becomes a new vault, an existing vault is opened as it is); the current vault is not moved.

## 0.118.0 - 2026-10-21

Settings > General has a Reset all settings button again: after a confirmation every setting, the colors and the fine-tuning in app.yml go back to factory values. The notes folder and this device's safe-area floors stay, and app.yml is copied to backups/config/ first.

## 0.117.1 - 2026-10-21

Support link: the About dialog, the README and the repository's Sponsor button point to the project's Ko-fi page.

## 0.117.0 - 2026-10-21

Android widgets show postponed and waiting tasks. On the today widget as the Day screen does: under "separate" done display in their own Postponed and Done, waiting plates after the cadences (in the plate colours, sorted like the app's closed sections), otherwise in place in their section, each with the app's status box before the text. On the lists widget they follow the open tasks of their list, with the status box before the text and the text in the status colour; a checklist's ticked items keep their strikethrough. Done and dropped tasks stay out of the widgets, as before.

## 0.116.3 - 2026-10-21

Android lists widget: a list's tasks are rows on the card with a hairline between them, instead of one numbered text, and a category is handled as in the app - under category headers it heads its block of rows in its chip colour (the alternating palette now counted down each list), otherwise it is a chip on the row. A task without a category shows its text alone.

## 0.116.2 - 2026-10-21

Android widgets: larger text throughout - the name, the section plates and category headers, the task rows (16sp, the phone screens' size) and the list cards.

## 0.116.1 - 2026-10-21

Android today widget fixed and brought in line with the Day screen. A task without a category or weekday marker showed "null [null]" in front of its text (a JSON null read as the word); now only the text. The category is no longer a chip in front of the marker: as in the app it heads its block of rows, in its chip colour, under the section plate (which now wears its cadence colour and count, as the app's plates do); with category headers off in Settings it stays a chip. A row is clamped to two lines with an ellipsis. Both widgets now wear the app's colour scheme - the device's light or dark palette under colors.yml - instead of the launcher's: background, text, muted text, lines, accent, the weekday marker tone and the category colours.

## 0.116.0 - 2026-10-21

Android widgets redrawn. "Hypomnema today" is now read-only: its rows no longer tick a task, a tap anywhere on a row opens the app on the Day (the name does the same, + still opens it with the add field ready). The rows are separated by a hairline and read as the Day screen reads them: the category in bold in its chip colour, the weekday marker ([MON,SAT]) muted, then the text; the header says "Hypomnema: today". "Hypomnema lists" shows only your own lists - the engine's category and Birthdays lists are gone from it - in alphabetical order, each as a card with its name, open count and its open tasks numbered under the name; a card tap opens the app on that list, and the header says "Hypomnema: lists". With neither widget editing anything the tap queue is gone from both halves: the Kotlin side writes nothing, the core no longer watches a queue file. Widget data now carries each task's category, chip colour and weekday marker.

## 0.115.2 - 2026-10-20

Markdown editor (journal, notes): formatting warnings show as the wavy underline only; the warning triangles in the gutter beside every flagged line are gone. YAML config files keep their error markers.

## 0.115.1 - 2026-10-20

Android widgets fixed and the list widget reworked. Both widgets showed "Couldn't add widget" in place of every row: a row's layout held a view class RemoteViews refuses (the priority bar), and a done task's strikethrough went through a setter RemoteViews may not call; the bar is now an image view and the strikethrough a text span. The list widget, now "Hypomnema lists", no longer asks for a list when placed: it shows every list - colour, group / name and open count - as a scrolling list, and a tap opens the app on that list; its name opens the app. The configure screen is gone.

## 0.115.0 - 2026-10-20

A second Android home-screen widget, "Hypomnema today": the day's tasks as the Day screen lays them out - under its section plates in the configured order, Exact date, General, Daily and so on - with the same checklist rows as the list widget: a tap ticks a task off, the name opens the app on the Day, + opens it with the day's add field ready. No configuration: place it and it shows today. The list widget and its mechanics are unchanged; the widget data now carries the day alongside the lists.

## 0.114.0 - 2026-10-20

A home-screen widget for Android: one list per widget, picked when the widget is placed (and again from the launcher's reconfigure). It shows the list's colour, name and open count over a scrolling checklist of its tasks; a row tap ticks the task (and unticks it on a checklist, where ticked items stay at the bottom), the name opens the app on that list, + opens it with the add field ready. The widget draws from a file the core publishes after every change and queues its taps for the core, which applies them while the app runs and otherwise at the next launch; it never needs the app open to tick a task. Light and dark follow the system. New plugin `src-tauri/plugins/widget/` (plain RemoteViews, no new Android libraries), `widget.rs` in the core with its tests, and one command, `widget_launch_target`, for the phone shell to follow a widget tap.

## 0.113.2 - 2026-10-20

The phone's Day header sync button gets the desktop's sync icon: the old one's arrowheads sat away from the ends of its arcs, and the arcs ran against the direction the spinner turns. The time under it is always 24-hour ("12:40", "15:05"), whatever the device locale.

## 0.113.1 - 2026-10-20

The Windows build stopped on Tauri's version check: 0.110.13 had moved the Tauri JS packages forward without the Rust crates. The crates now match the JS packages' major.minor - tauri 2.12, dialog 2.8, notification 2.6, opener 2.7, process 2.4, updater 2.13 - with notification and updater held at 2.6 and 2.13 rather than the newer 2.7 and 2.14, so they don't get ahead of npm. This pulls in webview2-com-sys 0.39.1, which bundles WebView2 SDK 1.0.3800.47; the SDK's license and notice text are unchanged, and the notices are regenerated.

## 0.113.0 - 2026-10-20

A new vault no longer starts blank. Its database gets Home and Work lists with a few tasks and one task on today, and its config files start with real entries instead of commented samples: a daily, a weekly and a monthly recurring rule, a birthday, two weekly focus phrases, a workday and a weekend reminder and two schedule blocks. All of it is ordinary content to edit or delete; `scheduled.yml` keeps its commented sample, since a one-off event with a made-up date would only go stale. A vault already in use is untouched: a config file it lacks still gets the commented sample. Sync treats the starter files like the samples, so a fresh device joining a Drive vault takes the other device's rules without a conflicted copy. "Try it with an example" now adds the welcome note, the journal entry, a scheduled event and two pointer tasks on top of the starter content. The README is restructured: centred header with badges, a contents list, a config file table, and screenshot slots to fill.

## 0.112.0 - 2026-10-20

Phone polish. More > Upcoming: the Add form sits at the top of each list instead of under it, a row opens on a tap (the Edit button is gone; Delete stays beside the row) and a closed row's text stops at two lines, and the Recurring list is ordered by where each rule's next firing falls in the calendar year - January first whatever the month - with that date shown on the row (`RecurringRuleView.next_occurrence`, "YYYY-MM-DD HH:MM" local, null for a cron that does not parse). The Day header gets a sync button on the right of the day navigation, for a phone signed in to Google: it runs a pass on demand, spins while one runs (automatic passes included) and carries the last pass's time under the icon ("12:40" today, "14 Oct" earlier, "never"); a failed last pass tints it. The Lists index draws a bigger fold triangle on a group row and indents the group's member lists one step further, as the desktop's All lists index does.

## 0.111.0 - 2026-10-20

Settings > Vault on the phone gets "Save a copy to Downloads": the vault as one zip archive (notes, journal, configs, the task mirror and the `state/` snapshot the database is rebuilt from; `app.db`, `backups/` and `.trash/` stay out) written to `Download/Hypomnema/` through `MediaStore`, which needs no permission on Android 10+. A vault kept in the app's own folder is deleted together with the app, and the panel now says so next to the button. The `vault_export` command takes a target path on other platforms; no desktop control yet.

## 0.110.13 - 2026-10-19

Dependency updates Dependabot proposed, taken in one step: the CodeMirror packages (view 6.43.14, state 6.7.6, language 6.13.1, commands, search, lang-markdown, language-data, lezer highlight), the Tauri JavaScript side (api 2.12.3, CLI 2.12.2, the dialog, notification, opener, process and updater plugins), `@types/node` 26 and jsdom 30.1.2; third-party notices regenerated. `@vitejs/plugin-react` stays at 4: version 6 needs Vite 8. The workflows move to `actions/checkout` 7, `setup-node` 7, `upload-artifact` 7, `rust-cache` 2.9, `gitleaks-action` 3 (Node 24 runtime, same behavior) and `tauri-action` 1.0 (the inputs this workflow uses are unchanged; `latest.json` now carries GitHub asset URLs).

## 0.110.12 - 2026-10-19

The repository is `publius-github/hypomnema` now: the updater endpoint, the website, README, SECURITY.md, the issue template, the About links and the crate metadata point at the new name (GitHub redirects the old one). The GitHub Pages address becomes `https://publius-github.github.io/hypomnema/`.

## 0.110.11 - 2026-10-19

The "Sign in with Google" button (Settings > Sync, the phone's first-run screen and its Settings) follows Google's sign-in branding guidelines: the four-color "G", 40px, Google's light and dark schemes, hover and press as the guidelines specify (`components/GoogleSignInButton.tsx`). README and `THIRD_PARTY_LICENSES.txt` note that the "G" is Google's trademark, used under those guidelines rather than the GPL.

## 0.110.10 - 2026-10-19

The project website in `site/` deploys to GitHub Pages (`pages.yml`, on every push to `main` that touches it), and README's three privacy-policy links point at <https://publius-github.github.io/app-hypomnema/privacy.html> instead of the HTML source in the repository.

## 0.110.9 - 2026-10-19

The release workflow records a SLSA build provenance attestation for the Windows installer (`actions/attest-build-provenance`), so `gh attestation verify Hypomnema_<version>_x64-setup.exe --repo publius-github/app-hypomnema` proves a download came out of this repository's workflow on the tagged commit; README's Install and Code signing policy say how. The step is skipped while the repository is private.

## 0.110.8 - 2026-10-19

On Windows the Google refresh token now lives in Credential Manager (a generic credential named `com.hypomnema.app.Hypomnema`, kept local to the machine) instead of a plain `google.json` in the roaming profile folder. The first sync or sign-out after upgrading moves an existing token file into the credential store and deletes it; signing out deletes the credential. SECURITY.md and the privacy page say so, and that uninstalling leaves the credential in place unless you sign out first. `keyring-core` and `windows-native-keyring-store` join the dependencies (notices regenerated); the tests run the same path against keyring-core's in-memory store.

## 0.110.7 - 2026-10-19

The phone's Journal and Notes editors are covered end to end: typing is saved once it pauses, a day switch saves what is still waiting, and an entry or note whose save keeps failing is not left behind for the next one (the same contract the desktop editors already had under test). `build-android.sh` resolves the release runtime classpath through Gradle before every build and stops when `scripts/general/notices/android-libraries.txt` differs from it, so the Android part of the third-party notices can no longer drift.

## 0.110.6 - 2026-10-19

A task title keeps at least 3rem of its row when the hover buttons come in, so a narrow day column with a wide font no longer squeezes it to nothing (where a click could not reach it; CI's Linux font did). The e2e suite opens the task dialog from the keyboard where the mouse path is not what is under test, and the width check now also measures a hovered row. `cargo deny` ignores the three `zip` 4 advisories with the reason: the updater only extracts archives, and this app's updates are NSIS executables; the stale glib ignore is gone.

## 0.110.5 - 2026-10-18

Leftovers of the retired Dropbox sync are gone from the code: comments, test fixtures, the phone's old-passphrase text and the task-mirror hint no longer name it. The warning for a vault inside a Dropbox, OneDrive or Google Drive folder stays.

## 0.110.4 - 2026-10-18

Licensing settled for publication. Copyright Siarhei Zverau in About, the README, the website and the privacy policy; GPL-3.0-only with an additional permission under section 7 for linking with Google Play services (`LICENSE-EXCEPTION.md`), so the Android build can be shared under the GPL; the name and logo are kept for the official app (`TRADEMARKS.md`: a distributed fork takes its own). Security reports go through GitHub private vulnerability reporting, other contact to publius.it@gmail.com. Contributions are signed off under the Developer Certificate of Origin, and CI checks every pull-request commit for it. About shows a donation link once one is set (`DONATE_URL`), and `.github/FUNDING.yml` is ready for the Sponsor button.

## 0.110.3 - 2026-10-18

A task row's priority star, drop and delete hover buttons close the row, after the time and the Priority/Overdue/Rate badges, and close the row with delete last; in a card at least 17rem wide they hold their room while unseen, so no badge shifts on hover (a narrower card cannot spare it from the title).

## 0.110.2 - 2026-10-18

The sync time under the Sync button is always 24-hour HH:MM; the About window is twice as wide.

## 0.110.1 - 2026-10-18

Settings search bar fills the row and Show advanced settings closes it at the tab line's right end; a task row's drop and delete hover buttons stand left of the time and Priority/Overdue badges, so the badges no longer shift on hover.

## 0.110.0 - 2026-10-18

- Settings is as wide as Upcoming, so hints no longer wrap into narrow columns.
- New setting Tasks > Task cards > "General tasks get the overdue mark": off, a one-off task left unfinished moves to today without the Overdue badge (recurring instances keep it; a mark already given clears).
- Section plates (Daily, Weekly, Priority...), list and group names are no longer uppercased: plates read in their own capitalization, names exactly as typed; plate labels, the Priority and the Overdue badges are bold at the task text size.
- In a recurring task's day list marker such as [MON,SAT] the day it fired on is bold.
- + New list and + New group are the same height.
- The completion-rate hint in Settings spells out when the Rate chip shows and when it does not.
- A new default journal template: a short evening review (mood and energy, went well, could be better, learned, grateful for, tomorrow's one thing). A vault still on the old default gets the new one; an edited template stays.

## 0.109.8 - 2026-10-18

The local Windows build (`scripts/windows/build.ps1`) no longer reinstalls `node_modules` on every run: it runs `npm ci` only when the folder is missing, was installed for another OS (after the WSL-side Android build), or holds packages that differ from `package-lock.json` (`scripts/general/node-modules-current.mjs`; a version bump alone does not count).

## 0.109.7 - 2026-10-18

The development build is its own app: `npm run app:dev` runs "Hypomnema Dev" (identifier `com.hypomnema.app.dev`), with its own per-device folder, sign-in and device id, beside an installed Hypomnema and never on its vault; the dev server no longer crashes on Windows when Cargo rewrites its output. Windows' "Show animations" off stops the sync spinner and the drag and toggle transitions. File errors name the file everywhere (backups, settings, the snapshot, the task mirror, sync, Notes copies). Tauri CLI matches the Tauri crate (2.11.5), so the installer records its bundle type for the updater; the Android build passes `--apk` the way that CLI takes it. Node is pinned in `.nvmrc` (22.23.3, what CI runs) and `engines` (22.22.2+ or 24.15+); the docs name Rust 1.98.0. Tests: a reminder toast opens its task, a Notes save that keeps failing holds the editor, reduced motion and high-contrast themes.

## 0.109.6 - 2026-10-18

License notices are complete. The third-party notices now carry the license of Microsoft's WebView2 loader, which the Windows binary links statically; the full list of Android libraries in the APK (80, from the release build's dependency tree, Google Play services marked as proprietary); and the authors and source of every package that ships without a license file. About names where the source code lives. README and the website say which parts of a build are not open source and whose trademarks Google, Drive, Windows and WebView2 are.

## 0.109.5 - 2026-10-18

Documentation that says only what is true. The README gains a Status section (pre-1.0, Windows the shipped platform, Android buildable but unpublished, installer not code-signed, one maintainer, no roadmap promised), names the six Settings tabs that exist (settings profiles were removed in 0.102.0), and shows the whole vault layout - `state/`, `.hypomnemasyncignore`, the synced `colors.yml` and `shared.yml`. It no longer claims macOS development works (only Windows and Linux are checked), and the code signing policy says CI signs the update artifacts, not the installer. CONTRIBUTING warns that a development build shares the installed app's per-device folder - remembered vault, Google sign-in, device id - and so opens the real vault; SECURITY no longer points Android users to a release that does not exist. The website's download button points at the latest release, its Android line says the app is not published yet, it links the source code, and the privacy policy's date matches its last change. The PR checklist includes the e2e run. `prune-target.mjs` rejects an unknown argument instead of pruning, and `--help` prints the usage.

## 0.109.4 - 2026-10-18

Release pipeline fixes. The release workflow could not start at all: it called CI with fewer token permissions than one of CI's jobs asks for, which GitHub rejects before running anything; it now grants exactly those. A release now ships the version already in `VERSION` - `release.sh`/`release.ps1` no longer bump it a second time (which left every release without a changelog entry); they refuse a missing CHANGELOG entry, manifests out of step, a branch behind origin or an existing tag, and `--check`/`-Check` runs the checks alone. The release workflow checks the tag and the CHANGELOG entry first, in a minute instead of after half an hour of gates, and uses the entry as the release notes. CI fails when the generated TypeScript bindings or `THIRD_PARTY_LICENSES.txt` are stale, runs weekly as well, cancels superseded pull request runs and pins the gitleaks version. Dependabot proposes updates to `development`, a week after a version is published.

## 0.109.3 - 2026-10-18

Build fixes. The local Windows build script (`build.ps1`) now stops when `npm ci` or the Tauri build fails; it used to carry on and copy an older installer from an earlier build into `releases/windows/` under the new version's name. It now copies only the installer this run produced. The version bump and release scripts keep `package-lock.json`'s own version in step (it had stayed at 0.105.3). CI runs Cargo with `--locked`, so a `Cargo.toml` change without its lockfile fails the checks. An engine test no longer fails on machines east of UTC+9 or west of UTC-10. The build instructions match the scripts: which local builds sign updater artifacts, one list of Linux packages, and Android prerequisites (JDK 17, SDK 36, NDK, `python3`, now checked by the script) with a note that Google sign-in in a self-built APK needs its own OAuth client.

## 0.109.2 - 2026-10-17

Data safety pass. A task changed while a sync pass is running is no longer lost when the pass brings in the other device's changes. A database restore from the snapshot that failed or was cut short is tried again on the next start instead of leaving an empty task list that would then be written over the snapshot and synced to the other devices. A device running an older app version stops syncing with "update the app on this device" instead of dropping fields it does not know (a list's group, a checklist) on every device. A database that cannot be replaced during a rebuild is left as it was, and if a rebuild fails the next pass merges again instead of uploading the old state. The daily database snapshot is also taken at each day change, not only when the app starts, so a desktop living in the tray keeps getting them. A note deleted on the other device goes to `.trash/`. An unreadable `app.db` is moved aside and rebuilt from the snapshot. The snapshot is read in one transaction, and restoring a backup no longer overwrites `app.db` in place.

## 0.109.1 - 2026-10-17

Security pass before going public. The app window can no longer be navigated away from the app: a link the interface fails to catch opens in the browser instead of replacing the app with a web page. A backup id with a `:` is refused (on Windows `C:name` would have pointed outside the backups folder). The Android build opts out of Auto Backup, so the vault and the device id do not go to Google's cloud backup. The release workflow keeps secrets out of third-party build code: no checkout leaves a token behind, the frontend is built in its own step without secrets, and the signing step runs no npm script; it runs in a `release` environment. SECURITY.md and the privacy policy say plainly that the desktop's Google token is an unencrypted file (the privacy policy wrongly offered a passphrase the desktop has no screen for), and the README says when a release is signed.

## 0.109.0 - 2026-10-17

Keyboard and screen-reader pass. Dialogs take focus when they open, keep Tab inside and give focus back on close; deleting a task from its card puts focus on Undo. Errors, Undo and due reminders are announced, and dragging a card with the keyboard says the task's and the day's names instead of internal ids. Task titles in the day columns stay readable (the hover buttons no longer reserve their width), the left bar fits the default window and scrolls on the smallest one, and the week's phrase no longer covers the header controls. Every text size follows Base font size, which Ctrl+= / Ctrl+- / Ctrl+0 now step; About and the README list the keyboard shortcuts. A due reminder opens its task on click. Each page has a heading for screen readers.

## 0.108.1 - 2026-10-17

The motto reads "Your mind. Organized." in About and on the website.

## 0.108.0 - 2026-10-17

New app icon on every platform: a black dog-eared H on a paper-white tile; About and the website show the serif Hypomnema wordmark with the motto "Your mind, organized."

## 0.107.7 - 2026-10-17

The Android build compiles without warnings: the desktop-only Google sign-in (the loopback OAuth flow, PKCE, token refresh and the stored token file) and the scheduler's quit and focus hooks are now built for the desktop only, instead of being compiled into the phone build unused. ts-rs no longer warns about serde attributes it does not read.

## 0.107.6 - 2026-10-17

Fixes from the functional audit. A task with neither a day nor a list no longer drops out of every view: clearing the date of a task added under a day, picking "No list" for an undated one, or undoing a delete whose list is gone now puts it in the quick-capture list (Inbox by default). Emptying old Notes trash only touches the entries the app put there - a `.trash` folder shared with another app (Obsidian uses the same name) used to lose any of its files or folders whose names started with a digit, for good. Adding a rule, event, birthday or reminder from a form to a config file that cannot be read (bytes that are not UTF-8, a lock) is refused with the file's name instead of replacing the whole file with the one new item - after which the engine would also have cleared the lost rules' tasks. Editing or deleting a recurring rule, a focus phrase, a day reminder or a schedule block names the item the editor was opened on, and the core refuses the write when the file changed in the meantime (a sync pass, an edit in Notes) instead of changing another item. When a Notes or Journal save fails, opening another note, entry or day stays on the unsaved one until it saves, rather than letting the next keystroke elsewhere replace it. A refused quick add gives the typed text back. The README and the rule editor now say what the engine has always done: removing a recurring rule, or changing its schedule, description or an item, clears that rule's past completed tasks too, so History, streaks and rates start over (the delete dialog used to claim past instances stay).

## 0.107.5 - 2026-10-17

Fixes and tests from the test-strategy audit. Putting a folder that has already synced under `.hypomnemasyncignore` no longer stops sync with "most of what this device had synced is gone" - the mass-deletion guard counted the ignored files as missing from Drive, so with more than the guard's share of the vault ignored every pass was refused; it now counts only files still shared. A file ignored after it synced no longer sits in the Sync tab as a change waiting to go up forever. A sync pass reads the ignore patterns once and hands them down instead of keeping them process-wide. When rebuilding the database after a sync merge is refused, the half-made new database is removed before the old one is put back. New tests cover opening a vault (the mandatory backup before a schema upgrade, rebuilding a missing database from the state snapshot, a broken snapshot stopping the open), the rebuild's rollback, every command's argument names against the Rust side, the phone calendar dropping a late month, and - through a fake core that can now refuse a command - what the window shows when the core says no: the config error banner, a rolled-back status change, and the mass-deletion guard's "Upload this vault again".

## 0.107.4 - 2026-10-17

Fixes and cleanup from the code-quality audit. A sync pass no longer writes the other device's version over a local file it cannot read at that moment (locked by another app, a cloud placeholder offline): only a file that is really missing is downloaded outright, any other read error lists the file under failed and the next pass tries again - before, edits in such a file could be lost without a conflicted copy. Io errors on Notes and Journal files and on every atomic write name the file ("io error on …\notes\a.md: Access is denied"). A task-mirror watcher that fails to start, and a settings reload that fails, are now written to the log instead of vanishing. The phone calendar no longer shows the previous month's projections when paging quickly. The start of a day is computed one way everywhere in the engine, including time zones whose DST change skips midnight. Under the hood: the four Notes/Journal editors (desktop and phone) share one autosave hook instead of four copies; the longest functions (mirror import, sync pass, recurring generation) are split into named steps with no change in behaviour; leftover dead code and stale "not wired yet" notes in the sync modules are gone, and blanket `dead_code` allowances no longer hide new dead code.

## 0.107.3 - 2026-10-17

Sync and responsiveness fixes from the architecture audit. Google Drive and sign-in requests now time out (30 s to connect, 120 s for a reply, 15 min for a whole file) and a server's `Retry-After` is honoured for at most 60 s: a connection that died mid-pass (a laptop put to sleep, a Wi-Fi switch) used to hang the pass for good, and since a pass holds the engine lock, the day's recurring tasks, the Markdown mirror, the state snapshot and every later sync stopped until restart. The banner for a broken config file no longer disappears after quick capture or a sync pass while the file is still broken (`vault-updated` from an emitter that read no config now carries `null`). Backlinks, journal search and the journal list walk the files without holding the vault lock, so opening a note no longer holds up task edits. The pending-changes count (Sync tab, the after-edit sync trigger) honours the vault's `.hypomnemasyncignore` before the first pass of a session and after switching vaults; the pass and the push share one vault walk.

## 0.107.2 - 2026-10-17

Build housekeeping, no change to the app. The Cargo target dir no longer grows without bound: the Windows and Android build scripts first run `scripts/general/prune-target.mjs`, which removes build output untouched for 7 days (`PRUNE_DAYS`) whenever a newer build of the same unit exists - every version bump used to leave a full copy of the test binaries and incremental caches behind, 118 GB by now. The dev profile keeps line tables only (none for dependencies), so a test binary is about 10 MB instead of 370 MB, and the lib no longer builds an iOS-only `staticlib` (a 1 GB archive per debug compile)

## 0.107.1 - 2026-10-17

Frontend structure, no visible change (the visual baselines of Reminders, Dashboard, Days and the phone day are pixel-identical). The store is assembled from slices - vault and settings, the task snapshot, undo, navigation - with the theme code beside them; `useAppStore` and its API are unchanged. Shared pieces replace repeated code: `useEditingTask` (Dashboard, Days), `useDayAmbient`/`DayAmbientLines` (the desktop day column and the phone's day), `OptionalColorField` (list and group dialogs), and one `RowListEditor` behind the three Reminders tabs. The schedule form's time fields are labelled

## 0.107.0 - 2026-10-17

A friendlier first run. The welcome screen offers *Try it with an example* beside *Select vault folder*: it opens an empty folder as a vault with two lists and their tasks (one with a description and subtasks), a daily, a weekly and a monthly rule, a scheduled event, a birthday, a weekly focus, a day reminder, two linked notes and today's journal entry - an ordinary vault made through the same code as your own edits. Notes on the desktop show the vault's own notes from the start instead of asking for a folder first (the phone already did); *Use another folder* in the sidebar still points it elsewhere. Settings keeps fine-tuning off the page until *Show advanced settings* is ticked (cadence buckets, generation, calendar projections, the Markdown mirror; app.yml `settings_advanced`) - a group already changed, or one a search lands in, shows either way

## 0.106.0 - 2026-10-17

Accessibility. Task cards move with the keyboard: focus a card, Space picks it up, the arrow keys carry it to another day or list, Space or Enter drops it, Escape puts it back - and Enter opens it; the drag instructions are read out. Rows that open an editor on click (Upcoming, Recurring, Reminders) and subtask titles are reachable with Tab and open with Enter. Dialogs are announced as dialogs, icon buttons by what they do, the open section and tab are marked, the editors and every form field are named. Contrast meets WCAG AA on both themes: the light theme's danger, warn, info and muted text and the dark theme's accent and danger are a little deeper or brighter, filled buttons on the dark theme use a darker shade of the accent so their white text stays readable for any accent, category headers adapt like the other object colors, and section counts are no longer dimmed. Checked by eslint-plugin-jsx-a11y and by axe-core over every screen in the e2e suite, which also gains keyboard specs; the visual baselines compare at zero tolerance

## 0.105.3 - 2026-10-16

Tailwind CSS 3 -> 4, with no visible change: all 41 screens of `npm run e2e:visual` (every section and Settings tab in both themes, the task dialog, the vault picker, the phone tabs) are pixel-identical before and after. The JS config is gone - the palette lives in src/styles.css as `@theme inline` over runtime variables renamed to `--rgb-*` (RGB triplets) and `--hex-*` (done/waiting/dropped marks), `.input`/`.btn-*` are `@utility` classes, and a few base rules keep Tailwind 3's rem line heights, border and placeholder colors, button cursor and date-field height. PostCSS runs @tailwindcss/postcss; autoprefixer is no longer needed. `npm audit` is now clean across all dependencies, dev tooling included

## 0.105.2 - 2026-10-16

Dependencies and tests. React 18 -> 19, notify 6 -> 8, rusqlite 0.32 -> 0.40 (bundled SQLite), ureq 2 -> 3 (both HTTP transports ported: every status comes back as a reply, bodies are read without a size cap, rustls with the bundled webpki roots as before). End-to-end tests: Playwright drives the production bundle in Chromium against an in-memory fake of the core (e2e/app/backend.ts, through Tauri's mockIPC) - boot, every section, adding, completing, deleting and undoing a task, the task editor, search, settings search, notes, journal, the vault picker, the light theme - and `npm run e2e:visual` keeps per-machine pixel baselines of every screen, both themes and the phone tabs. Coverage reports: `npm run coverage` (v8) and cargo llvm-cov, both uploaded by CI, which also runs the e2e suite; e2e and the configs are type-checked (tsconfig.node.json) and linted

## 0.105.1 - 2026-10-16

Open-source audit fixes, no change to how the app works. Sync refuses remote paths that could leave the vault or that Windows would rewrite (`..`, `.`, empty segments, `\`, `:`, control characters, trailing dot or space, device names like CON or nul.md) - they stay on the device that has them, like an ignored file (sync_paths.rs, with tests). rustls 0.23.43 -> 0.23.46 (RUSTSEC-2026-0285/0346/0348/0349); serde_yaml (archived) replaced by its maintained continuation serde_norway, same API and output; dev tooling: vitest 2 -> 5 (critical tinypool advisory), vite 6.4.4, postcss 8.5.30, typescript-eslint 8.71.2. A long-run engine invariant test (no duplicate (rule, period), no-op reruns, kept statuses, superseded deletions stay gone); tests of the largest modules moved to <module>/tests.rs. CI: read-only token, actions pinned to commit SHAs, Rust pinned to 1.98.0, a Windows clippy/test job, an audit job (cargo-deny with src-tauri/deny.toml, npm audit of runtime dependencies, gitleaks); release.yml grants write only to the build job; Dependabot grouped and capped. Repo hygiene: .editorconfig, .gitattributes (LF), an opt-in .githooks/pre-commit, a .gitignore cut from the Visual Studio template to what the project produces, the full Contributor Covenant 2.1, README badges and an accurate note on when a deleted generated task comes back, SECURITY known limitations, dead links to retired planning docs removed from code comments; the installer targets list NSIS only

## 0.105.0 - 2026-10-16

Readiness for other users. A diagnostic log, hypomnema.log in the app's config folder: panics, failed commands, render crashes, unhandled rejections and background failures (state export, daily backup, automatic sync), rotated at log_max_kb (app.yml, 1 MiB). About gains Copy diagnostics (version, platform, the log's tail - copied for the user to read and paste, never sent), Show log file and Report a problem (the GitHub bug form, prefilled with the version; the form gains a Diagnostics field). A render crash shows a "Something went wrong" screen with Reload instead of a blank window. Before a schema upgrade the database is snapshotted to backups/db/pre-upgrade-*.db (listed in the restore list; if the copy fails the upgrade does not run). Poisoned-lock unwraps in the Drive provider use lock_or_recover. CI runs on development too, and release.yml runs the full CI before building an installer. README: Troubleshooting and uninstall notes; the privacy policy mentions the log

## 0.104.1 - 2026-10-16

The updater signing key's local file is ~/.tauri/hypomnema.key (was app-pkb.key) in build.sh, build.ps1 and the docs - rename the file to match

## 0.104.0 - 2026-10-16

The startup update check can be turned off: Settings > General > Updates (update_check, default on, desktop only; the privacy policy says so). README gains a code signing policy section (build only in CI, roles, privacy statement) for a SignPath Foundation application. build-android.sh copies APKs to an extra folder only when APK_COPY_DIR is set instead of a hardcoded personal path, and the per-machine notes leave CLAUDE.md

## 0.103.1 - 2026-10-16

Open-source readiness: the updater checks the renamed repository (publius-github/app-hypomnema) instead of relying on GitHub's redirect from app-pkb; the release workflow passes HYPOMNEMA_GOOGLE_DESKTOP_CLIENT_SECRET (and an optional HYPOMNEMA_GOOGLE_DESKTOP_CLIENT_ID variable) so CI-built installers can sign in to Google; the desktop OAuth client id can be overridden at build time for self-builds; release.ps1 syncs Cargo.lock for the right crate name; the window title and leftover app-pkb names are gone; README gains an Install section, plus CONTRIBUTING, a code of conduct, issue and PR templates and license metadata in the manifests

## 0.103.0 - 2026-10-16

Task rules sync between devices: retention, catch-up window, cron-by-day, done-list cleanup at rollover, priority overdue, the cadence bucket thresholds, the quick-capture list and the completion-rate inputs move from the per-device app.yml into .hypomnema/config/shared.yml, which syncs like colors.yml - the engine runs on every device, and different rules on two devices would clean up and generate differently. They keep their Settings controls. On first open a device whose app.yml holds non-default values for them writes those into shared.yml; one at the defaults waits for the file to sync in. shared.yml is editable in Notes > Config. Phone settings trimmed to match the desktop: text size is fixed at 16px, Appearance and Tasks & engine merge into one General panel (theme, done display, capture list, notifications, retention, catch-up, cron time), and the snooze length, the engine-run button and the sync timings and guard leave the phone's Settings (still in app.yml)

## 0.102.0 - 2026-10-16

Settings made short for publishing: from 86 controls on 9 tabs to 44 on 6 (General, Tasks, Recurring & calendar, Capture & alerts, Data, Sync). Fine-tuning keeps its defaults and moves to app.yml - column spacing and plates, opacities, chip size, done-hold and undo timings, snooze and toast lengths, sync interval/debounce/focus/quit/guard, mirror ids/agenda/today days, the streak strip - and app.yml is now editable in Notes > Config next to colors.yml; the bottom of Settings links both. Removed: the invisible gap band and its four knobs (breaks are plain space), the database snapshot switch (always on - sync depends on it), settings profiles. Merged: weekday + [EVERYDAY] markers into one switch, the rate chip and its alert-only switch into Off / Below threshold / Always, bold category headers into category headers, tray icon + close to tray into Keep running in the tray, list and list-task sorting into one; the four fold-by-default switches are gone - a fold clicked on a plate is now remembered across restarts. An app.yml from an older version is rewritten once without colors and retired fields

## 0.101.0 - 2026-10-16

The color scheme syncs: every color setting moves out of the per-device settings/app.yml into .hypomnema/config/colors.yml, which travels with the vault like the other user configs, so the phone shows the same colors as the desktop. A missing colors.yml means the default colors; colors left in an old app.yml are ignored. colors.yml is edited in Notes > Config (it opens on the colors in use) or written by a profile apply, and is backed up before every rewrite. The phone's Settings drop the cadence color pickers and the screen-edge inset fields (still settable in app.yml)

## 0.100.5 - 2026-10-16

Journal: the entry header gets the same day stepper as the Dashboard and Days headers - ‹ ›, the date picker and Back to today when away from it - and the sidebar drops its own Today button and date field, keeping only the list of entries

## 0.100.4 - 2026-10-16

One ‹ / › arrow button for stepping a view by a period - the Dashboard and Days day grid, the Journal day, the Calendar and History month and the Review week now share the same look (the last three used < > before); the Notes editor header drops its "Ctrl/Cmd+click a link to open it" hint

## 0.100.3 - 2026-10-16

The page area always keeps room for its scrollbar, so the header controls (Days, + Task) stand in the same spot on Dashboard, Days and Lists whether or not the page scrolls

## 0.100.2 - 2026-10-16

All-lists index never opens a group view any more: with flat groups a group's row scrolls (Lists page) or pages (dashboard) to its first member list instead; the group view is entered from the group chip on a list header or a group tile

## 0.100.1 - 2026-10-16

All-lists index: a jump on the Lists page lands the column a little below the top edge, so its highlight ring is no longer cut off; top-level lists start at the left edge, under the groups' ▸ markers, which are a size larger, and group members hang one step past the group's name

## 0.100.0 - 2026-10-16

Notes: Markdown headings stay bold and colored but no longer grow - every line of a note is the text size. Alt+Z toggles word wrap in the editor (for the session, across notes): off, a long Tab-aligned table keeps its rows on one line and scrolls sideways. Page headers: the view controls on Dashboard, Days and Lists share one component with one spacing - the same gap between controls and before + Task; the Lists page's column count is called Lists, as on the dashboard; the dashboard's Days count moves to the right end, where the Days page has it

## 0.99.0 - 2026-10-16

Colors leave Settings: every color control is gone from the Settings page - the Appearance palette (accent, background, panels, borders, text tones) and the contrast floor, cadence and status-mark colors, category chip coloring, closed-section plate colors, gap fill, day header, reminder, weekly focus, weekday marker, rate alert and list date chip colors; they are still read from app.yml and profiles, edited by hand. New defaults from the owner's profile: weekly cadence amber #d8ac5f, category chip blue #5194e6, dropped mark #b76262, weekday marker violet #bb9dc8, Not done, dropped folded by default, the exact-date stripe kept inside lists, and a lighter dark-theme secondary text (#bfbfbf). The framed section-panel layout is removed (section_cards, section_gap, category_gap_bands): the flat list view is the only one. Section plates (DAILY, WEEKLY, DONE...) are bold. Breaks: three stripes still open the closed blocks, but between Postponed / Done, waiting / Done / Dropped there are now two

## 0.98.0 - 2026-10-16

Colors adapt to the theme: every object color - cadence plates and stripes, category/list/date chips, status marks, section rails, list and group dots, the day header, reminder, weekly focus and weekday marker tones - keeps its hue but is moved in lightness (OKLCH) just far enough to read on the current theme: lighter on dark panels, darker on light ones, judged against the actual surface colors. The floor is a new Settings > Appearance option, Color contrast floor (Off / 3:1 / 4.5:1 WCAG AA - default / 7:1 AAA); marks stop at 3:1, and a color that already reads is left exactly as picked

## 0.97.0 - 2026-10-16

New default color palette, tuned for both themes: every object color is picked in OKLCH at the lightness that reads best on dark and light panels alike (about 3.7-4.1:1 on all four surfaces). Cadences: exact coral #df4645, daily teal #0a8c81, weekly blue #2f7dda, monthly violet #8b68db, yearly pink #cb5092, General neutral; closed plates and status marks: postponed amber #a97205, waiting cyan #0a88a5, done green #079042, dropped neutral gray #797d85; category chip steel #6b7f98 (alternate pair lime #5a8a05 / orange #c95e05), habit-rate alert orange #c95e05; the varied chip palette is twelve hues on the same rule. Main text, weekday marker and the list date chip follow the theme by default

## 0.96.7 - 2026-10-16

New defaults: editor line numbers on, dashboard split 75, UI and editor font size 16, and Postponed, waiting and dropped sections start unfolded (Done still folds); the color defaults set here were replaced in 0.97.0

## 0.96.6 - 2026-10-15

Settings regrouped so related settings sit together: Appearance keeps only the theme, one palette list (incl. main and secondary text) and fonts; Views is now Pages - Left bar, Dashboard (split, weekly focus color), Lists page, History (streak marks); Task cards splits into Card colors, Chips & categories (with the category block headers), Weekday markers (with their color) and Completion rate; Columns opens with the column layout (sections and separators, moved from Views) and a Postponed and done tasks group holding the done display, sort, hold-before-move, plate colors, fold defaults and closed-row opacity, and Day columns gain the day header and reminder colors; Data gets Journal & notes (editor line numbers, stamps, day tasks, template) and Done tasks cleanup (retention, clear done list tasks, delete-done, archived lists)

## 0.96.5 - 2026-10-15

Page layout is set on the pages, not in Settings: the Dashboard header gains a Lists column count and the Groups Folded/Flat switch beside its Days count, and Settings > Views drops Day columns on the Days page, Grid columns on the Lists page, the dashboard's list-column count and the grouped-lists switch (all already on their page headers); the Settings content width setting is gone - the page is exactly as wide as its tab strip on one line

## 0.96.4 - 2026-10-15

About tells the truth about the network: nothing goes to the developer, Google Drive sync goes through your own Drive, the desktop app checks GitHub for updates; it also carries the copyright line, the GPL no-warranty notice and the full third-party license texts (THIRD_PARTY_LICENSES.txt, generated by scripts/general/third-party-licenses.mjs and compiled in); the repo gains an English README, a static website with a privacy policy (site/), SECURITY.md and this changelog

## 0.96.3 - 2026-10-15

Desktop rail: Sync also runs a Google Drive pass after the engine when an account is signed in, and shows the last pass's day and time under the button (red, with the error in the tooltip, when it failed; scheduler passes update it too); the theme toggle leaves the rail - it stays in Settings > Appearance

## 0.96.2 - 2026-10-15

Phone Settings gets an About panel: the desktop dialog's text, logo and version (shared AboutContent), the version shown on its index row

## 0.96.1 - 2026-10-15

Phone polish: Day and Journal share one header (DayHeader: left action, the day's name over its date between drawn chevrons, the label as the date picker, Today only away from today), bigger drawn icons for search/menu/arrows; task-row PRIORITY/OVERDUE/Rate badges stack in a fixed column reserved on the right instead of wrapping under some titles; the Lists index shows groups open in place with their lists indented under a ▾/▸ fold (remembered per phone) and a ⋯ into the group screen; the hardware back button goes through Tauri's back-button listener, registered only while a step is left to undo, and steps back to Day on today before the press that closes the app

## 0.96.0 - 2026-10-15

Conflicts resolved in place, smarter reminders, a richer Journal: the conflict list's "Compare and resolve" shows a file against its conflicted copy line by line and keeps one (the other goes to .trash/), the Notes tree badges conflicted copies; reminders can fire N minutes ahead, toasts last a set time and leave when their task is checked off, and a fresh start folds already-passed reminders into one summary instead of a burst; the desktop Journal steps days with ‹ › and Alt+←/→, names the weekday, folds its index by year with month headings, shows "On this day" entries from earlier years and the day's tasks under the header; History's daily streaks carry a strip of their newest instances

## 0.95.1 - 2026-10-15

Notes edited on both devices merge again: the sync's line merge and the editors' save merge take a note's Created / Last edited header off and merge it on its own (earliest Created, latest Last edited) instead of reading two devices' different Last edited minutes as a same-line clash; saves and the sync's apply of a download share a file lock across read-merge-write; every editor (desktop and phone Journal/Notes) queues its saves one at a time, marks itself saved only when nothing was typed after the landing save (a stale "Saved" let the watcher reload over fresh typing), and keeps a failed save for the next flush with a "Not saved · Retry" indicator; conflict log times in local time; note saves poke the sync scheduler

## 0.95.0 - 2026-10-15

Editor saves merge instead of overwriting: journal_save/kb_write take the text the editor started from and three-way merge with what changed on disk under it (a sync pass bringing the other device's edit), same-line clashes keep the disk version as a "conflicted copy edited elsewhere" logged under "to review"; all four editors settle onto the merged text and reread on an external change when nothing is unsaved. Sync writes are atomic (write_atomic_bytes, fsync before rename), .trash/ and staging files never travel, .hypomnemasyncignore excludes paths of the user's choosing, CRLF/LF compared alike in line merges, merge stamps in milliseconds (migration 020) compared as instants with a device-id tie-break. Notes: a folder can no longer be pasted into itself, .hypomnema/ outside config/ cannot be deleted/moved from the tree, dotted folder renames keep the typed name, rename/move save the pending edit and follow the open note

## 0.94.0 - 2026-10-15

Sync without hand-merging: text files (md/txt/yml) edited on both devices merge line by line against a kept base (diffy three-way merge), only same-line edits leave a conflicted copy, now named phone/desktop and never overwriting an earlier one; conflict log names devices and puts open copies first as "to review" (shared ConflictList); the phone syncs a few seconds after an edit (scheduler's after-edit trigger on mobile, debounce default 15 s, set in phone Settings)

## 0.93.2 - 2026-10-14

Phone Day screen: header on a three-column grid with the date as a plain label over a hidden date picker and Today only away from today; task rows tighter, with PRIORITY/OVERDUE/rate badges small and on the title's own line

## 0.93.1 - 2026-10-14

Sync: a config file still holding its seeded sample gives way to the other device's version instead of becoming a conflicted copy

## 0.93.0 - 2026-10-14

Sync-safe row ids and background sync on Android: tasks/lists/groups get ids two devices cannot both mint (ids.rs - generated tasks derived from (rule_key, period_key) and stamped untouched, lists/groups from their name, the rest random), carry-over collapses (rule, period) twins keeping the acted-on copy, restore folds same-name lists/groups, an engine pass follows a merging sync; Android keeps a pass alive through a dataSync foreground service

## 0.92.0 - 2026-10-14

Remove Dropbox sync: sync_dropbox, sync_dropbox_oauth and dropbox_link gone (PKCE + OauthTransport kept in oauth.rs), dropbox_* commands and bindings, DropboxLink; sync_now is Google only and returns SyncSummary; the phone's passphrase lock reduced to removing a leftover one; DECISIONS/ARCHITECTURE/DOGFOOD on Google Drive

## 0.91.0 - 2026-10-14

Android Google sign-in: tauri-plugin-google-auth (Play services AuthorizationClient, Kotlin in a tracked plugin source set), token per pass with clear-on-401, google_pull_vault for first run, phone onboarding and Settings > Sync on Google, sync_now from the phone's triggers, Error::SignInExpired

## 0.90.0 - 2026-10-14

Desktop Google sign-in (PKCE loopback, tokens via secret_store) and Drive sync: sync_now, per-account sync space, scheduler (start, interval, after edits, on focus, on quit), Settings > Sync tab with conflict log and double-sync warning; build.ps1 picks up the client secret

## 0.89.0 - 2026-10-14

Google Drive sync provider (appDataFolder, headRevisionId markers, post-write revision check, duplicate-name handling); sync cycle merges duplicates and treats unlisted manifest paths as remote deletions

## 0.88.1 - 2026-10-13

Sync spaces (per remote/account manifest + merge base), mass-deletion guard (sync_mass_delete_guard_percent, RemoteWiped, Upload this vault again), provider-generic run_pass - groundwork for Google Drive sync

## 0.88.0 - 2026-10-13

Defaults follow the Mine2 profile; per-section fold defaults for Postponed / Done, waiting / Done / Dropped; bold category header option; a picked weekday-marker color is no longer faded by its opacity

## 0.87.1 - 2026-10-13

Not done, dropped tasks get their own closed section after Done (slate plate, dropped_plate_color) instead of sharing Done

## 0.87.0 - 2026-10-13

Quieter columns: sections as framed panels with a cadence rail, category named once per block, closed sections fold, closed rows fade, Rate only when alerting; dropped mark color (red); done display separate by default

## 0.86.0 - 2026-10-13

Defaults: section plate height 100%, category chips alternate teal #0d9488 / orange #ea580c

## 0.85.0 - 2026-10-13

Phone mirrors the desktop columns: shared day/list section layout (plates, gap stripes, Priority, closed sections), TaskRow follows TaskCard (chips, badges, status cycle, subtasks, Drop)

## 0.84.0 - 2026-10-13

Closed section plates get their own colors in Card colors (Postponed rose, Done waiting teal, Done green); per-section cadence-stripe toggles and the plate micro-group removed

## 0.83.0 - 2026-10-13

List view is the only view: rows everywhere incl. Dashboard, fixed stripe gaps; card view, per-gap px and list-view/fill toggles removed; stripe look defaults 60/50/15/100/20

## 0.82.1 - 2026-10-13

Gap stripes: empty space spread evenly, so row-to-band and band-to-band distances match

## 0.82.0 - 2026-10-13

List view gaps become fixed glow stripes: 1 per category, 2 per section, 3 before closed sections (list_gap_stripe)

## 0.81.0 - 2026-10-13

Gap fill: max thickness keeps tall gaps to a thin centered band, opacity setting

## 0.80.0 - 2026-10-13

List view gaps: a soft-edged color band replaces the hatch (gap_fill_* settings)

## 0.79.1 - 2026-10-13

Gap hatch goes single-direction diagonal; Markdown editor keeps only the VS Code palette

## 0.79.0 - 2026-10-13

Shared List view look: hatch color/spacing/inset, plate text scales with plate height; per-section cadence stripes; VS Code is the only theme palette

## 0.78.1 - 2026-10-12

List view: the column wears the card fill, rows go transparent again

## 0.78.0 - 2026-10-12

List view on the Lists page, cross-hatched block and section gaps, taller plates, rows keep the card fill

## 0.77.0 - 2026-10-12

Days List view moves to Settings, hatched category gaps, A-Z Postponed/Done, varied chips skip cadence hues

## 0.76.1 - 2026-10-12

Days List view frames each block: first row gets the top hairline too

## 0.76.0 - 2026-10-12

Days page List view: tasks as hairline-split rows instead of cards

## 0.75.0 - 2026-09-18

Fine-tuning hides behind a checkbox that ticks itself

## 0.74.1 - 2026-09-18

Profile scope folded by tab, no duplicate today-only switches

## 0.74.0 - 2026-09-18

Settings regrouped by what they configure, with a search box

## 0.73.15 - 2026-09-18

Lazy editor chunk, in-app dialogs on the phone, KB watcher ignores .hypomnema, dependabot

## 0.73.14 - 2026-09-18

Tests for the store's optimistic paths, the read-only projections and the reminders overview

## 0.73.13 - 2026-09-18

Desktop and phone share the Review data, search and task-draft logic through hooks

## 0.73.12 - 2026-09-18

Commands reject with {kind, message}; no rejection is swallowed without a trace

## 0.73.11 - 2026-09-18

Typed invoke: every IPC call is checked against a Commands map

## 0.73.10 - 2026-09-18

Review and Calendar refetch once per change, not twice

## 0.73.9 - 2026-09-18

lib.rs splits into command modules, state and watchers; mutexes recover from poisoning

## 0.73.8 - 2026-09-18

Mirror and state exports move off the command path onto a debounced worker

## 0.73.7 - 2026-09-18

Deep bug sweep: 38 fixes across engine, sync, mirror and both frontends

## 0.73.6 - 2026-09-18

Six bug fixes: schedule-block times, the review's extra day, dropped tasks on the phone

## 0.73.5 - 2026-09-18

The dashboard's day count moves from Settings to a Days dropdown in its own header

## 0.73.4 - 2026-09-16

Icon gets a pure-white bold meander and a bright rim so it holds up on a dark taskbar

## 0.73.3 - 2026-09-16

A second launch brings the running window back instead of starting another copy

## 0.73.2 - 2026-09-16

About shows the logo with its HYPOMNEMA / The Meander Habit label; root app-icon.png matches the new mark

## 0.73.1 - 2026-09-16

One app icon on desktop and Android: the meander H on a slate tile

## 0.73.0 - 2026-09-16

Recurring tasks wear a completion Rate chip that turns loud below a threshold

## 0.72.3 - 2026-09-16

Enter in the task dialog's title saves and closes it

## 0.72.2 - 2026-09-12

Done, waiting mark defaults to a muted blue

## 0.72.1 - 2026-09-12

Waiting section reads DONE, WAITING, and its mark takes a calm teal of its own

## 0.72.0 - 2026-09-12

Notes carry Created and Last edited lines, and tasks gain Waiting and Dropped statuses

## 0.71.1 - 2026-09-09

All-lists index lines its names up on one axis

## 0.71.0 - 2026-09-09

Groups switch moves into the Lists header, and the All-lists index keeps the groups under flat

## 0.70.0 - 2026-09-09

Groups fill from inside, flat list panels, hideable sections, and safe-area fixes

## 0.69.0 - 2026-09-09

Phone settings become a panel index, Dropbox linking and unlink from Settings, switch and blur-commit controls, SVG tab icons, inline note forms

## 0.68.4 - 2026-09-09

Day gets a persistent add-task row, Notes banner adopts the vault, done-display in phone settings, back-button re-arm fix

## 0.68.3 - 2026-09-09

Group view: highlight the clicked list, rail index inside the group, new lists join it, mouse back leaves it

## 0.68.2 - 2026-09-09

Groups open as a full panel view; the phone's back button steps back; auto lists off the phone index

## 0.68.0 - 2026-09-09

Checklist lists that keep their checked items, and list groups on the panel

## 0.66.0 - 2026-09-09

Bring the phone up to desktop parity: search, undo, day context, review, config editing

## 0.65.0 - 2026-09-09

Give the phone's tasks the signals the desktop's have

## 0.64.5 - 2026-09-09

Notes find the vault on their own; the welcome screen keeps its margins

## 0.64.4 - 2026-09-08

Ask Android for file access, and give the chooser the whole screen

## 0.64.3 - 2026-09-08

Browse to a folder instead of filling in a form

## 0.64.2 - 2026-09-08

Keep the phone layout out from under the system bars

## 0.64.1 - 2026-09-08

Say at the top of the roadmap where it actually stands

## 0.64.0 - 2026-09-08

The rest of the desktop, in a shape a phone can hold

## 0.63.0 - 2026-09-08

Encrypt the one secret worth encrypting, and sign real releases

## 0.62.1 - 2026-09-08

Say what the phone is holding while it has no signal

## 0.62.0 - 2026-09-08

Edit a task in full on the phone, and sync without asking

## 0.61.0 - 2026-09-08

Merge two devices' edits instead of reporting them

## 0.60.0 - 2026-09-08

A phone can keep its own vault, with no Dropbox

## 0.59.0 - 2026-09-08

Push local changes back to Dropbox

## 0.58.0 - 2026-09-08

Phone UI: day, lists, journal, notes, settings

## 0.57.1 - 2026-09-08

Retry transient network failures in the Dropbox transport

## 0.57.0 - 2026-09-08

The phone opens the pulled vault and runs the app against it

## 0.56.2 - 2026-09-08

Escape non-ASCII in the Dropbox-API-Arg header

## 0.56.1 - 2026-09-08

Keep the PKCE verifier across an app restart; app-folder marker

## 0.56.0 - 2026-09-08

Dropbox sync core and the Android vault-linking screen
