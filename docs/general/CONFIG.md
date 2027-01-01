# Vault, configuration and engine rules

Where the app keeps its files, what each config file holds and how the task engine behaves. The module-level map is in [ARCHITECTURE.md](ARCHITECTURE.md); everyday use is in [USAGE.md](USAGE.md).

## Your data: the vault

The app keeps its working files in a hidden `.hypomnema` folder inside the vault (like `.git` in a repository); your own content sits at the top level:

```
<vault>/
  journal/                # journal entries
  <notes>                 # knowledge base (unless another folder is set)
  .hypomnemaignore        # hides paths from the notes tree
  .hypomnemasyncignore    # paths sync leaves on this device (same syntax)
  .trash/                 # deleted notes, and files deleted on another device
  .hypomnema/
    app.db                # SQLite: tasks, lists, state (a cache, rebuilt from state/)
    state/                # text snapshot of the database, the copy that syncs
    settings/app.yml      # this device's app settings
    config/               # your YAML config files (see below), synced
    tasks/                # Markdown mirror of manual tasks (editable both ways)
    backups/              # daily database snapshot + copies of configs before overwrite
    plugins-data/<id>/    # what a bundled plugin keeps (docs/general/PLUGINS.md), synced
```

The `tasks/` mirror (enabled in Settings) holds one file per list plus `scheduled.md`: edit tasks in bulk in any text editor and the changes are imported back. Lines are sorted by status (open, postponed, done but waiting, done, dropped), subtasks inside their task too, and a task with subtasks stands between blank lines; moving a line within its status changes the order in the app.

## Configuration

One file per rule type in `.hypomnema/config/`; subfolders work as "packs": any `*.yml` in them is merged into recurring/scheduled/birthdays by its top-level key. Edits are picked up live by a file watcher; a broken file never touches your data, the last valid state stays in effect and a banner shows the error with its file and line.

```yaml
# recurring.yml - repeating tasks
tasks:
  - schedule: "0 0 1 * *"        # cron
    description: "Monthly"
    items:
      - "{05 Finance} pay bills for apartment"   # {List} task text
  - schedule: "0 8 * * *"
    id: weigh-in                 # optional: keeps the Tracker history through schedule/text changes
    metrics: [weight]            # optional: checking the task off asks for these Tracker values
    items:
      - "{Health} Weigh in"
  - schedule: "0 0 * * 1#1,1#3"  # 1st and 3rd Monday of the month (5L = last Friday)
    every: 2m                    # optional: only every 2nd month (2w = every 2nd week), counted from `from`
    from: 2026-12-01             # the week / month the count starts in (absent: a fixed reference)
    items:
      - "{Home} change the filter"

# scheduled.yml - one-off dated events
events:
  - date: 2026-09-14
    title: "{02 Personal} dentist appointment"
    time: "10:30"                # optional

# birthdays.yml - birthdays
birthdays:
  - name: "John Smith"
    date: "03-14"                # MM-DD
    year: 1985                   # optional, to show the age
```

| File | What it holds | Synced |
|---|---|---|
| `recurring.yml` | Repeating tasks: a cron schedule, a description, the task items | yes |
| `scheduled.yml` | One-off dated events, with an optional time | yes |
| `birthdays.yml` | Birthdays as MM-DD, with an optional year for the age | yes |
| `weekly-focus.yml` | The week's focus phrase: one per ISO week in order, or `every: 1w` / `2w` / `3m` + `from: YYYY-MM-DD` to hold each phrase that long from that day's week (Monday) or month (the app always writes both), or `rotation: week_of_month` (1st week of a month = 1st phrase..., 5 phrases at most, a week with no phrase of its own shows none); the order of the list is what the rotations follow, and the Reminders page moves a phrase up or down | yes |
| `day-reminders.yml` | A line under the day columns it falls on: `schedule` is a cron like the recurring rules' (only the day counts), with the same optional `every` / `from`; the older `day_type` (workday, weekend, mon..sun) still works and becomes a schedule when edited in the app | yes |
| `day-schedule.yml` | Blocks of the daily schedule | yes |
| `metrics.yml` | The numbers the Tracker follows: `id` (the key values are stored under), optional `name`, `description` (free text), `unit`, `decimals`, `goal`, `better` (down / up / none), `line` (what the day view draws: raw / mean, the 7-day mean) and `rollup` (how a week or month folds: avg / sum / last). New metrics made in the app get an id in kebab-case from the name. The values themselves are app state, not part of this file | yes |
| `templates/journal.md` | The journal template, supports `{{date}}` | yes |
| `colors.yml` | The color scheme, edited in Notes > Config; absent means the defaults | yes |
| `shared.yml` | Retention, catch-up and the other task rules, written by their Settings controls | yes |
| `cards.yml` | Settings > Tasks (how tasks show), used only while Sync task card settings is on for that device | yes |
| `../settings/app.yml` | This device's app settings and fine-tuning without a Settings control (`plugins_enabled`: the bundled plugins switched on here) | no |

## Engine rules

- Generation runs at startup, on Sync, when the day changes and when configs change. Duplicates are impossible: the `rule_runs` ledger remembers every generated (rule, period) pair, so restarts and config edits never repeat a task.
- Your edits and statuses are never overwritten: regeneration only creates what is missing. Deleting an instance a later firing has already replaced removes it for good; deleting the rule's current one (today's, or the latest still-due weekly or monthly firing) brings it back on the next run. To stop a rule, edit or remove it in its file.
- Overdue open tasks move to today marked overdue (at most one open copy per rule); daily tasks never count as overdue.
- A weekly, monthly or yearly task missed several times in a row stays one task, the latest, with `x2`, `x3`... on its overdue mark. The earlier ones are closed as "Not done, dropped" on their own days, so the Review and the completion rates count them as not done; checking the task off completes only the latest. Occurrences missed while the app was not running are counted as far back as the catch-up window reaches.
- Removing a rule removes all of its tasks, completed ones from past days included, so History, streaks and completion rates start over for it; only a task already done today stays. A rule is identified by its schedule, description and item text, so changing any of them counts as removing the old rule and adding a new one (the rule editor says so); the alert threshold can change freely. The Tracker keeps the outcome of every done or dropped day even after its task is gone, and a rule with an `id:` keeps its Tracker history on one row through such changes (give it the id before the change, not in the same edit; a rule with several items keeps them apart as `id/1`, `id/2`...). Completed tasks are otherwise cleaned up by the retention setting.
