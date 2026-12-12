use std::path::Path;

use chrono::{Datelike, NaiveDate, Weekday};
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::config_files::{
    load_yaml, parse_every, parse_from, periods_since, schedule_fires_on, ConfigError,
};
use crate::error::Result;

#[derive(Debug, Default, Deserialize)]
pub(crate) struct WeeklyFocusFile {
    /// "cycle" (default) or "week_of_month"
    #[serde(default)]
    pub(crate) rotation: Option<String>,
    /// cycle only: each phrase lasts this long, "2w" or "3m"
    #[serde(default)]
    pub(crate) every: Option<String>,
    /// cycle with `every`: the week / month the count starts from
    #[serde(default)]
    pub(crate) from: Option<String>,
    #[serde(default)]
    pub(crate) phrases: Vec<String>,
}

/// What is wrong with the file's rotation keys, one line each.
pub(crate) fn focus_problems(file: &WeeklyFocusFile) -> Vec<String> {
    let mut out = Vec::new();
    match file.rotation.as_deref() {
        None | Some("cycle") | Some("week_of_month") => {}
        Some(other) => out.push(format!(
            "unsupported rotation '{other}', expected cycle or week_of_month"
        )),
    }
    if let Some(e) = &file.every {
        if let Err(m) = parse_every(e) {
            out.push(m);
        }
    }
    if let Err(m) = parse_from(file.from.as_deref()) {
        out.push(m);
    }
    let weeks = crate::config_files::WEEKS_IN_MONTH;
    if file.rotation.as_deref() == Some("week_of_month") && file.phrases.len() > weeks {
        out.push(format!(
            "by the week of the month only the first {weeks} phrases are used, one for each week"
        ));
    }
    out
}

/// The 1-based week of its month an ISO week falls in, by its Thursday
/// (the day ISO uses to say which year a week belongs to), so a month
/// has 4 or 5 whole weeks and none is split.
fn week_of_month(date: NaiveDate) -> usize {
    let thursday = date - chrono::Duration::days(i64::from(date.weekday().num_days_from_monday()))
        + chrono::Duration::days(3);
    ((thursday.day0() / 7) + 1) as usize
}

/// The phrase for the week `date` is in. A plain cycle is pinned per
/// ISO week in the database (`focus_for_week`); the other modes are
/// worked out from the date alone, so the same week reads the same on
/// every device: `week_of_month` gives the 1st week the 1st phrase, the
/// 2nd the 2nd, and so on (a week with no phrase of its own has none); a cycle with
/// `every` moves to the next phrase every 2 weeks / 3 months from
/// `from`.
fn focus_phrase(
    conn: &Connection,
    file: &WeeklyFocusFile,
    date: NaiveDate,
) -> Result<Option<String>> {
    Ok(focus_index(conn, file, date)?.map(|i| file.phrases[i].clone()))
}

/// The step a cycle counts by when it is worked out from the date: a step
/// longer than a week, or any step with a start day (one week each from a
/// chosen Monday too). None = a bare one-week cycle, pinned week by week.
fn dated_cycle(
    file: &WeeklyFocusFile,
) -> Option<(crate::config_files::EveryStep, Option<NaiveDate>)> {
    let step = file.every.as_deref().and_then(|e| parse_every(e).ok())?;
    let from = parse_from(file.from.as_deref()).ok().flatten();
    (step.count() > 1
        || from.is_some()
        || matches!(step, crate::config_files::EveryStep::Months(_)))
    .then_some((step, from))
}

/// The index `focus_phrase` picks for the week `date` is in.
fn focus_index(
    conn: &Connection,
    file: &WeeklyFocusFile,
    date: NaiveDate,
) -> Result<Option<usize>> {
    let n = file.phrases.len();
    if n == 0 {
        return Ok(None);
    }
    if file.rotation.as_deref() == Some("week_of_month") {
        return Ok(Some(week_of_month(date) - 1).filter(|&i| i < n));
    }
    if let Some((step, from)) = dated_cycle(file) {
        return Ok(Some(
            periods_since(step, from, date)
                .div_euclid(step.count())
                .rem_euclid(n as i64) as usize,
        ));
    }
    let week = date.iso_week();
    focus_for_week(conn, week.year(), week.week(), n)
}

/// The days one phrase holds the focus, both ends included.
#[derive(Debug, Clone, PartialEq, Serialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct PhraseSpan {
    pub start: String,
    pub end: String,
}

/// For each phrase, the stretch of days it holds the focus that is under
/// way today or comes next, so the list can say "until 20 Dec" or "from
/// 4 Jan"; None for a phrase that never comes up (past the 5th week of
/// the month) or not within six years. A bare one-week cycle is pinned
/// week by week as it comes, so its future is read on from this week's
/// phrase (`current`), one more each week, and it starts this Monday.
fn phrase_spans(
    file: &WeeklyFocusFile,
    today: NaiveDate,
    current: Option<usize>,
) -> Vec<Option<PhraseSpan>> {
    let n = file.phrases.len();
    let mut spans: Vec<Option<PhraseSpan>> = vec![None; n];
    if n == 0 {
        return spans;
    }
    let monday =
        |d: NaiveDate| d - chrono::Duration::days(i64::from(d.weekday().num_days_from_monday()));
    let this_monday = monday(today);
    let dated = dated_cycle(file);
    let by_week = file.rotation.as_deref() == Some("week_of_month");
    let index_on = |d: NaiveDate| -> Option<usize> {
        if by_week {
            Some(week_of_month(d) - 1).filter(|&i| i < n)
        } else if let Some((step, from)) = dated {
            Some(
                periods_since(step, from, d)
                    .div_euclid(step.count())
                    .rem_euclid(n as i64) as usize,
            )
        } else if d < this_monday {
            None
        } else {
            let weeks = (monday(d) - this_monday).num_days() / 7;
            current.map(|c| (c + weeks as usize) % n)
        }
    };
    let day = chrono::Duration::days(1);
    // back to where today's run began
    let mut start = today;
    if let Some(now) = index_on(today) {
        for _ in 0..800 {
            if index_on(start - day) != Some(now) {
                break;
            }
            start -= day;
        }
    }
    let fmt = |d: NaiveDate| d.format("%Y-%m-%d").to_string();
    let mut run: Option<(usize, NaiveDate)> = None;
    let mut left = n;
    let mut d = start;
    for _ in 0..(366 * 6) {
        let index = index_on(d);
        if run.map(|(i, _)| Some(i)) != Some(index) {
            if let Some((i, from)) = run.take() {
                if spans[i].is_none() {
                    spans[i] = Some(PhraseSpan {
                        start: fmt(from),
                        end: fmt(d - day),
                    });
                    left -= 1;
                    if left == 0 {
                        break;
                    }
                }
            }
            run = index.map(|i| (i, d));
        }
        d += day;
    }
    spans
}

#[derive(Debug, Default, Deserialize)]
pub(crate) struct DayRemindersFile {
    #[serde(default)]
    pub(crate) reminders: Vec<DayReminder>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct DayReminder {
    /// The older way to say when: workday | weekend | mon..sun. Still
    /// read; the app writes `schedule` instead, and an entry with a
    /// schedule ignores it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub day_type: String,
    /// When it shows: a cron like the recurring rules' ("0 0 * * 1,3",
    /// "0 0 * * 5L"); only the day matters, not the time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub schedule: Option<String>,
    /// Only every 2nd week / 3rd month of the schedule ("2w", "3m"),
    /// counted from `from`, as on a recurring rule.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub every: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub from: Option<String>,
    pub text: String,
}

impl DayReminder {
    /// Whether the reminder shows on the day.
    pub(crate) fn shows_on(&self, date: NaiveDate) -> bool {
        match &self.schedule {
            Some(schedule) => {
                schedule_fires_on(schedule, self.every.as_deref(), self.from.as_deref(), date)
            }
            None => matches_day_type(&self.day_type, date),
        }
    }

    /// What is wrong with the entry, if anything.
    pub(crate) fn problem(&self) -> Option<String> {
        if self.text.trim().is_empty() {
            return Some("a reminder needs some text".into());
        }
        match &self.schedule {
            Some(schedule) => {
                if let Err(e) = croner::Cron::new(schedule).parse() {
                    return Some(format!("invalid schedule '{schedule}': {e}"));
                }
                if let Some(Err(e)) = self.every.as_deref().map(parse_every) {
                    return Some(e);
                }
                parse_from(self.from.as_deref()).err()
            }
            None if !DAY_TYPES.contains(&self.day_type.to_lowercase().as_str()) => Some(format!(
                "a reminder needs a schedule (or a day type: {})",
                DAY_TYPES.join(", ")
            )),
            None => None,
        }
    }
}

#[derive(Debug, Default, Deserialize)]
pub(crate) struct DayScheduleFile {
    #[serde(default)]
    pub(crate) blocks: Vec<ScheduleBlock>,
}

/// The whole day-schedule model compares `from`/`to` against a
/// zero-padded "HH:MM" clock string (`currentAndNextBlock` on the
/// frontend sorts and compares them lexicographically), so a
/// hand-written `from: 9:00` would sort after 23:00 and never read as
/// the current block. chrono parses it happily, so normalize the pair
/// on the way out of the file; a time that is not a clock time at all
/// is left as written and surfaces as an invalid block.
pub(crate) fn normalized_blocks(file: DayScheduleFile) -> Vec<ScheduleBlock> {
    let pad = |value: &str| {
        chrono::NaiveTime::parse_from_str(value, "%H:%M")
            .map(|t| t.format("%H:%M").to_string())
            .unwrap_or_else(|_| value.to_string())
    };
    file.blocks
        .into_iter()
        .map(|block| ScheduleBlock {
            from: pad(&block.from),
            to: pad(&block.to),
            label: block.label,
        })
        .collect()
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct ScheduleBlock {
    pub from: String,
    pub to: String,
    pub label: String,
}

/// Day types a `day-reminders.yml` entry may target, in the order the
/// Reminders section offers them.
pub const DAY_TYPES: &[&str] = &[
    "workday", "weekend", "mon", "tue", "wed", "thu", "fri", "sat", "sun",
];

#[derive(Debug, Serialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct DayContext {
    pub date: String,
    pub reminders: Vec<String>,
}

#[derive(Debug, Serialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct DashboardContext {
    pub focus: Option<String>,
    pub days: Vec<DayContext>,
    pub blocks: Vec<ScheduleBlock>,
    pub errors: Vec<ConfigError>,
}

/// day_type matching (req. 13): workday | weekend | mon..sun.
fn matches_day_type(day_type: &str, date: NaiveDate) -> bool {
    let weekday = date.weekday();
    match day_type.to_lowercase().as_str() {
        "workday" => !matches!(weekday, Weekday::Sat | Weekday::Sun),
        "weekend" => matches!(weekday, Weekday::Sat | Weekday::Sun),
        "mon" | "monday" => weekday == Weekday::Mon,
        "tue" | "tuesday" => weekday == Weekday::Tue,
        "wed" | "wednesday" => weekday == Weekday::Wed,
        "thu" | "thursday" => weekday == Weekday::Thu,
        "fri" | "friday" => weekday == Weekday::Fri,
        "sat" | "saturday" => weekday == Weekday::Sat,
        "sun" | "sunday" => weekday == Weekday::Sun,
        _ => false,
    }
}

/// Cycle rotation (req. 11-12): each ISO week gets the next phrase after
/// the most recently assigned week; the assignment is persisted so the
/// phrase never changes mid-week, even if the list is edited.
fn focus_for_week(
    conn: &Connection,
    iso_year: i32,
    iso_week: u32,
    phrase_count: usize,
) -> Result<Option<usize>> {
    if phrase_count == 0 {
        return Ok(None);
    }
    let existing: Option<i64> = conn
        .query_row(
            "SELECT phrase_index FROM weekly_focus_state
             WHERE iso_year = ?1 AND iso_week = ?2",
            (iso_year, iso_week),
            |row| row.get(0),
        )
        .optional()?;
    if let Some(index) = existing {
        return Ok(Some((index as usize) % phrase_count));
    }
    let last: Option<i64> = conn
        .query_row(
            "SELECT phrase_index FROM weekly_focus_state
             ORDER BY iso_year DESC, iso_week DESC LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    let index = match last {
        Some(last) => ((last as usize) + 1) % phrase_count,
        None => 0,
    };
    conn.execute(
        "INSERT INTO weekly_focus_state (iso_year, iso_week, phrase_index)
         VALUES (?1, ?2, ?3)",
        (iso_year, iso_week, index as i64),
    )?;
    Ok(Some(index))
}

/// Everything the Reminders section shows: the three files' contents in
/// file order (so the section can edit them by index) plus the state
/// they produce right now - this week's focus phrase and today's
/// matching reminders.
#[derive(Debug, Serialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct RemindersOverview {
    pub focus: Option<String>,
    /// Rotation mode from weekly-focus.yml: "cycle" or "week_of_month".
    pub rotation: String,
    /// cycle: each phrase lasts this long ("2w", "3m"); None = one week
    pub every: Option<String>,
    pub from: Option<String>,
    pub phrases: Vec<String>,
    /// For each phrase, its days now or next (`phrase_spans`).
    pub phrase_spans: Vec<Option<PhraseSpan>>,
    pub reminders: Vec<DayReminder>,
    pub blocks: Vec<ScheduleBlock>,
    pub today: String,
    /// The reminder texts matching `today`.
    pub today_reminders: Vec<String>,
    pub errors: Vec<ConfigError>,
}

pub fn overview(
    conn: &Connection,
    config_dir: &Path,
    today: NaiveDate,
) -> Result<RemindersOverview> {
    let mut errors = Vec::new();
    let focus_file = load_yaml::<WeeklyFocusFile>(config_dir, "weekly-focus.yml", &mut errors)
        .unwrap_or_default();
    let reminders_file =
        load_yaml::<DayRemindersFile>(config_dir, "day-reminders.yml", &mut errors)
            .unwrap_or_default();
    let schedule_file = load_yaml::<DayScheduleFile>(config_dir, "day-schedule.yml", &mut errors)
        .unwrap_or_default();

    errors.extend(
        focus_problems(&focus_file)
            .into_iter()
            .map(|message| ConfigError {
                file: "weekly-focus.yml".into(),
                line: None,
                message,
            }),
    );
    let current = focus_index(conn, &focus_file, today)?;
    let focus = current.map(|i| focus_file.phrases[i].clone());
    let spans = phrase_spans(&focus_file, today, current);
    let today_reminders = reminders_file
        .reminders
        .iter()
        .filter(|r| r.shows_on(today))
        .map(|r| r.text.clone())
        .collect();

    Ok(RemindersOverview {
        focus,
        rotation: focus_file.rotation.unwrap_or_else(|| "cycle".into()),
        every: focus_file.every,
        from: focus_file.from,
        phrases: focus_file.phrases,
        phrase_spans: spans,
        reminders: reminders_file.reminders,
        blocks: normalized_blocks(schedule_file),
        today: today.format("%Y-%m-%d").to_string(),
        today_reminders,
        errors,
    })
}

pub fn dashboard_context(
    conn: &Connection,
    config_dir: &Path,
    dates: &[String],
) -> Result<DashboardContext> {
    let mut errors = Vec::new();

    let focus_file = load_yaml::<WeeklyFocusFile>(config_dir, "weekly-focus.yml", &mut errors)
        .unwrap_or_default();
    let reminders_file =
        load_yaml::<DayRemindersFile>(config_dir, "day-reminders.yml", &mut errors)
            .unwrap_or_default();
    let schedule_file = load_yaml::<DayScheduleFile>(config_dir, "day-schedule.yml", &mut errors)
        .unwrap_or_default();

    errors.extend(
        focus_problems(&focus_file)
            .into_iter()
            .map(|message| ConfigError {
                file: "weekly-focus.yml".into(),
                line: None,
                message,
            }),
    );

    let mut focus = None;
    let mut days = Vec::new();
    for (i, date_str) in dates.iter().enumerate() {
        let Ok(date) = NaiveDate::parse_from_str(date_str, "%Y-%m-%d") else {
            continue;
        };
        if i == 0 {
            focus = focus_phrase(conn, &focus_file, date)?;
        }
        days.push(DayContext {
            date: date_str.clone(),
            reminders: reminders_file
                .reminders
                .iter()
                .filter(|r| r.shows_on(date))
                .map(|r| r.text.clone())
                .collect(),
        });
    }

    Ok(DashboardContext {
        focus,
        days,
        blocks: normalized_blocks(schedule_file),
        errors,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use std::fs;
    use std::path::PathBuf;

    fn setup(name: &str) -> (Connection, PathBuf) {
        let conn = Connection::open_in_memory().unwrap();
        db::migrate(&conn).unwrap();
        let dir = std::env::temp_dir().join(format!("hypomnema-reminders-{name}"));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        (conn, dir)
    }

    #[test]
    fn day_type_matching() {
        let monday = NaiveDate::from_ymd_opt(2026, 8, 24).unwrap();
        let saturday = NaiveDate::from_ymd_opt(2026, 8, 29).unwrap();
        assert!(matches_day_type("workday", monday));
        assert!(!matches_day_type("workday", saturday));
        assert!(matches_day_type("weekend", saturday));
        assert!(matches_day_type("mon", monday));
        assert!(matches_day_type("Saturday", saturday));
        assert!(!matches_day_type("nonsense", monday));
    }

    #[test]
    fn focus_rotates_per_iso_week_and_is_stable_within_week() {
        let (conn, dir) = setup("focus");
        fs::write(
            dir.join("weekly-focus.yml"),
            "rotation: cycle\nphrases:\n  - \"A\"\n  - \"B\"\n",
        )
        .unwrap();

        // week 35 of 2026 assigned first phrase, repeatedly
        let ctx1 = dashboard_context(&conn, &dir, &["2026-08-24".to_string()]).unwrap();
        assert_eq!(ctx1.focus.as_deref(), Some("A"));
        let ctx1b = dashboard_context(&conn, &dir, &["2026-08-26".to_string()]).unwrap();
        assert_eq!(ctx1b.focus.as_deref(), Some("A"));

        // next ISO week cycles to the next phrase, then wraps
        let ctx2 = dashboard_context(&conn, &dir, &["2026-08-31".to_string()]).unwrap();
        assert_eq!(ctx2.focus.as_deref(), Some("B"));
        let ctx3 = dashboard_context(&conn, &dir, &["2026-09-07".to_string()]).unwrap();
        assert_eq!(ctx3.focus.as_deref(), Some("A"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reminders_and_blocks_delivered_per_day() {
        let (conn, dir) = setup("ctx");
        fs::write(
            dir.join("day-reminders.yml"),
            "reminders:\n  - day_type: workday\n    text: \"Plan first hour\"\n  - day_type: sat\n    text: \"Rest\"\n",
        )
        .unwrap();
        fs::write(
            dir.join("day-schedule.yml"),
            "blocks:\n  - from: \"09:00\"\n    to: \"12:30\"\n    label: \"Deep work\"\n",
        )
        .unwrap();

        let ctx = dashboard_context(
            &conn,
            &dir,
            &["2026-08-28".to_string(), "2026-08-29".to_string()],
        )
        .unwrap();
        assert_eq!(ctx.days[0].reminders, vec!["Plan first hour"]); // Friday
        assert_eq!(ctx.days[1].reminders, vec!["Rest"]); // Saturday
        assert_eq!(ctx.blocks.len(), 1);
        assert!(ctx.errors.is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn block_times_are_zero_padded_on_read() {
        let (conn, dir) = setup("blocks-padding");
        fs::write(
            dir.join("day-schedule.yml"),
            "blocks:\n  - from: \"9:00\"\n    to: \"12:30\"\n    label: \"Deep work\"\n",
        )
        .unwrap();

        // a hand-written "9:00" would sort after "23:00" and never read
        // as the current block
        let ctx = dashboard_context(&conn, &dir, &["2026-08-28".to_string()]).unwrap();
        assert_eq!(ctx.blocks[0].from, "09:00");
        assert_eq!(ctx.blocks[0].to, "12:30");

        let today = NaiveDate::from_ymd_opt(2026, 8, 28).unwrap();
        let view = overview(&conn, &dir, today).unwrap();
        assert_eq!(view.blocks[0].from, "09:00");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn phrase_spans_give_each_phrase_its_days_now_or_next() {
        let span = |a: &str, b: &str| {
            Some(PhraseSpan {
                start: a.into(),
                end: b.into(),
            })
        };
        let file = |yaml: &str| serde_yaml::from_str::<WeeklyFocusFile>(yaml).unwrap();
        // Saturday 12 Dec 2026, in the ISO week of Monday 7 Dec
        let today = NaiveDate::from_ymd_opt(2026, 12, 12).unwrap();

        // two weeks each from Monday 30 Nov: A 30 Nov-13 Dec, B next, then A again
        let cycle = file("every: 2w\nfrom: \"2026-11-30\"\nphrases: [A, B, C]\n");
        assert_eq!(
            phrase_spans(&cycle, today, None),
            vec![
                span("2026-11-30", "2026-12-13"),
                span("2026-12-14", "2026-12-27"),
                span("2026-12-28", "2027-01-10"),
            ]
        );

        // a bare weekly cycle reads on from this week's pinned phrase
        let weekly = file("phrases: [A, B, C]\n");
        assert_eq!(
            phrase_spans(&weekly, today, Some(1)),
            vec![
                span("2026-12-21", "2026-12-27"),
                span("2026-12-07", "2026-12-13"),
                span("2026-12-14", "2026-12-20"),
            ]
        );

        // by the week of the month: December's 2nd week is 7-13 Dec; its
        // 5th (Thursday 31 Dec) is 28 Dec-3 Jan; the 6th phrase never comes
        let by_week = file("rotation: week_of_month\nphrases: [W1, W2, W3, W4, W5, W6]\n");
        let spans = phrase_spans(&by_week, today, None);
        assert_eq!(spans[1], span("2026-12-07", "2026-12-13"));
        assert_eq!(spans[4], span("2026-12-28", "2027-01-03"));
        assert_eq!(spans[0], span("2027-01-04", "2027-01-10"));
        assert_eq!(spans[5], None);
    }

    #[test]
    fn overview_reports_today_and_keeps_going_past_a_broken_file() {
        let (conn, dir) = setup("overview");
        fs::write(
            dir.join("weekly-focus.yml"),
            "rotation: cycle\nphrases:\n  - \"Focus A\"\n",
        )
        .unwrap();
        fs::write(
            dir.join("day-reminders.yml"),
            "reminders:\n  - day_type: fri\n    text: \"Weekly review\"\n  - day_type: weekend\n    text: \"Rest\"\n",
        )
        .unwrap();
        // a broken schedule file is an error entry, not a failed overview
        fs::write(dir.join("day-schedule.yml"), "blocks: [\n").unwrap();

        let friday = NaiveDate::from_ymd_opt(2026, 8, 28).unwrap();
        let view = overview(&conn, &dir, friday).unwrap();
        assert_eq!(view.focus.as_deref(), Some("Focus A"));
        assert_eq!(view.rotation, "cycle");
        assert_eq!(view.today, "2026-08-28");
        assert_eq!(view.today_reminders, vec!["Weekly review"]);
        assert_eq!(view.reminders.len(), 2);
        assert!(view.blocks.is_empty());
        assert_eq!(view.errors.len(), 1);
        assert_eq!(view.errors[0].file, "day-schedule.yml");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn dashboard_context_flags_unknown_rotation_and_skips_bad_dates() {
        let (conn, dir) = setup("rotation");
        fs::write(
            dir.join("weekly-focus.yml"),
            "rotation: random\nphrases:\n  - \"A\"\n",
        )
        .unwrap();
        let ctx = dashboard_context(
            &conn,
            &dir,
            &["not-a-date".to_string(), "2026-08-24".to_string()],
        )
        .unwrap();
        // the unparseable date is dropped, the rest of the window stands
        assert_eq!(ctx.days.len(), 1);
        assert_eq!(ctx.days[0].date, "2026-08-24");
        assert!(ctx
            .errors
            .iter()
            .any(|e| e.message.contains("unsupported rotation 'random'")));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_shrunk_phrase_list_still_resolves_a_pinned_week() {
        let (conn, dir) = setup("shrunk");
        fs::write(
            dir.join("weekly-focus.yml"),
            "phrases:\n  - \"A\"\n  - \"B\"\n  - \"C\"\n",
        )
        .unwrap();
        // pin two weeks: A, then B
        dashboard_context(&conn, &dir, &["2026-08-24".to_string()]).unwrap();
        let ctx = dashboard_context(&conn, &dir, &["2026-08-31".to_string()]).unwrap();
        assert_eq!(ctx.focus.as_deref(), Some("B"));
        // the list loses its second entry: the pinned index wraps instead
        // of indexing past the end
        fs::write(dir.join("weekly-focus.yml"), "phrases:\n  - \"A\"\n").unwrap();
        let ctx = dashboard_context(&conn, &dir, &["2026-08-31".to_string()]).unwrap();
        assert_eq!(ctx.focus.as_deref(), Some("A"));
        let _ = fs::remove_dir_all(&dir);
    }

    fn focus_on(conn: &Connection, dir: &Path, date: &str) -> Option<String> {
        dashboard_context(conn, dir, &[date.to_string()])
            .unwrap()
            .focus
    }

    #[test]
    fn week_of_month_gives_each_week_of_a_month_its_own_phrase() {
        let (conn, dir) = setup("wom");
        fs::write(
            dir.join("weekly-focus.yml"),
            "rotation: week_of_month\nphrases:\n  - \"W1\"\n  - \"W2\"\n  - \"W3\"\n  - \"W4\"\n",
        )
        .unwrap();
        // December 2026: Thursdays are the 3rd, 10th, 17th, 24th, 31st
        assert_eq!(focus_on(&conn, &dir, "2026-11-30").as_deref(), Some("W1")); // week of Thu Dec 3
        assert_eq!(focus_on(&conn, &dir, "2026-12-06").as_deref(), Some("W1"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-07").as_deref(), Some("W2"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-14").as_deref(), Some("W3"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-21").as_deref(), Some("W4"));
        // a 5th week with no 5th phrase has no focus: a phrase is its week's own
        assert_eq!(focus_on(&conn, &dir, "2026-12-28").as_deref(), None);
        // January 2027: Thu Jan 7 is in its 1st week
        assert_eq!(focus_on(&conn, &dir, "2027-01-04").as_deref(), Some("W1"));
        // a 5th phrase is allowed, a 6th is not; the rotation is refused over 5
        crate::config_files::append_focus_phrase(&dir, "W5".into()).unwrap();
        assert_eq!(focus_on(&conn, &dir, "2026-12-28").as_deref(), Some("W5"));
        assert!(crate::config_files::append_focus_phrase(&dir, "W6".into()).is_err());
        crate::config_files::set_focus_options(&dir, "cycle", None, None).unwrap();
        crate::config_files::append_focus_phrase(&dir, "W6".into()).unwrap();
        assert!(crate::config_files::set_focus_options(&dir, "week_of_month", None, None).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_phrase_moves_and_the_comments_stay() {
        let (_conn, dir) = setup("move");
        fs::write(
            dir.join("weekly-focus.yml"),
            "# head\nphrases:\n  - \"A\" # a\n\n  - \"B\"\n  - \"C\"\n",
        )
        .unwrap();
        crate::config_files::move_focus_phrase(&dir, 2, "C", 0).unwrap();
        let raw = fs::read_to_string(dir.join("weekly-focus.yml")).unwrap();
        assert_eq!(
            raw,
            "# head\nphrases:\n  - \"C\"\n\n  - \"A\" # a\n  - \"B\"\n"
        );
        crate::config_files::move_focus_phrase(&dir, 0, "C", 1).unwrap();
        let raw = fs::read_to_string(dir.join("weekly-focus.yml")).unwrap();
        assert_eq!(
            raw,
            "# head\nphrases:\n  - \"A\" # a\n\n  - \"C\"\n  - \"B\"\n"
        );
        // a phrase changed elsewhere since it was opened: nothing is written
        assert!(crate::config_files::move_focus_phrase(&dir, 0, "Z", 1).is_err());
        assert!(crate::config_files::move_focus_phrase(&dir, 0, "A", 3).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_cycle_with_every_holds_each_phrase_for_n_weeks_or_months() {
        let (conn, dir) = setup("every");
        fs::write(
            dir.join("weekly-focus.yml"),
            "every: 2w\nfrom: 2026-12-07\nphrases:\n  - \"A\"\n  - \"B\"\n",
        )
        .unwrap();
        assert_eq!(focus_on(&conn, &dir, "2026-12-07").as_deref(), Some("A"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-20").as_deref(), Some("A"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-21").as_deref(), Some("B"));
        assert_eq!(focus_on(&conn, &dir, "2027-01-04").as_deref(), Some("A"));
        assert_eq!(focus_on(&conn, &dir, "2026-11-30").as_deref(), Some("B")); // before the anchor
        fs::write(
            dir.join("weekly-focus.yml"),
            "every: 3m\nfrom: 2026-10-15\nphrases:\n  - \"A\"\n  - \"B\"\n",
        )
        .unwrap();
        assert_eq!(focus_on(&conn, &dir, "2026-12-31").as_deref(), Some("A"));
        assert_eq!(focus_on(&conn, &dir, "2027-01-01").as_deref(), Some("B"));
        assert_eq!(focus_on(&conn, &dir, "2027-03-31").as_deref(), Some("B"));
        assert_eq!(focus_on(&conn, &dir, "2027-04-01").as_deref(), Some("A"));
        // one week each from a chosen day: the first phrase from that day's Monday
        fs::write(
            dir.join("weekly-focus.yml"),
            "every: 1w\nfrom: 2026-12-09\nphrases:\n  - \"A\"\n  - \"B\"\n  - \"C\"\n",
        )
        .unwrap();
        assert_eq!(focus_on(&conn, &dir, "2026-12-07").as_deref(), Some("A"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-13").as_deref(), Some("A"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-14").as_deref(), Some("B"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-21").as_deref(), Some("C"));
        assert_eq!(focus_on(&conn, &dir, "2026-12-06").as_deref(), Some("C")); // the week before
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn bad_rotation_keys_are_reported() {
        let (conn, dir) = setup("badkeys");
        fs::write(
            dir.join("weekly-focus.yml"),
            "rotation: cycle\nevery: 2x\nfrom: soon\nphrases:\n  - \"A\"\n",
        )
        .unwrap();
        let ctx = dashboard_context(&conn, &dir, &["2026-12-07".to_string()]).unwrap();
        assert_eq!(ctx.errors.len(), 2);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn setting_the_rotation_keeps_phrases_and_comments() {
        let (_conn, dir) = setup("setopts");
        fs::write(
            dir.join("weekly-focus.yml"),
            "# my focus\nrotation: cycle\nphrases:\n  - \"A\" # keep\n  - \"B\"\n",
        )
        .unwrap();
        crate::config_files::set_focus_options(
            &dir,
            "cycle",
            Some("2w".into()),
            Some("2026-12-07".into()),
        )
        .unwrap();
        let raw = fs::read_to_string(dir.join("weekly-focus.yml")).unwrap();
        assert_eq!(
            raw,
            "# my focus\nrotation: cycle\nevery: 2w\nfrom: 2026-12-07\nphrases:\n  - \"A\" # keep\n  - \"B\"\n"
        );
        crate::config_files::set_focus_options(&dir, "week_of_month", Some("2w".into()), None)
            .unwrap();
        let raw = fs::read_to_string(dir.join("weekly-focus.yml")).unwrap();
        assert!(raw.contains("rotation: week_of_month") && !raw.contains("every"));
        assert!(crate::config_files::set_focus_options(&dir, "random", None, None).is_err());
        assert!(
            crate::config_files::set_focus_options(&dir, "cycle", Some("zz".into()), None).is_err()
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_scheduled_reminder_shows_on_its_days_and_an_old_day_type_still_works() {
        let (conn, dir) = setup("scheduled");
        fs::write(
            dir.join("day-reminders.yml"),
            "reminders:\n  - schedule: \"0 0 * * 3,5\"\n    text: \"Wed or Fri\"\n  - schedule: \"0 0 * * 3\"\n    every: 2w\n    from: 2026-12-07\n    text: \"Every other Wed\"\n  - schedule: \"0 0 * * 1#1\"\n    text: \"First Monday\"\n  - day_type: weekend\n    text: \"Rest\"\n",
        )
        .unwrap();
        let days = [
            "2026-12-07",
            "2026-12-09",
            "2026-12-11",
            "2026-12-12",
            "2026-12-16",
            "2026-12-23",
        ]
        .map(String::from);
        let ctx = dashboard_context(&conn, &dir, &days).unwrap();
        assert!(ctx.errors.is_empty(), "{:?}", ctx.errors);
        let on = |i: usize| ctx.days[i].reminders.clone();
        assert_eq!(on(0), vec!["First Monday"]); // Mon Dec 7
        assert_eq!(on(1), vec!["Wed or Fri", "Every other Wed"]); // Wed Dec 9
        assert_eq!(on(2), vec!["Wed or Fri"]); // Fri
        assert_eq!(on(3), vec!["Rest"]); // Sat
        assert_eq!(on(4), vec!["Wed or Fri"]); // Wed Dec 16: the off week
        assert_eq!(on(5), vec!["Wed or Fri", "Every other Wed"]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_reminder_without_a_schedule_or_day_type_is_refused() {
        let bare = DayReminder {
            day_type: String::new(),
            schedule: None,
            every: None,
            from: None,
            text: "x".into(),
        };
        assert!(bare.problem().is_some());
        let bad = DayReminder {
            schedule: Some("nope".into()),
            ..bare.clone()
        };
        assert!(bad.problem().is_some());
        let good = DayReminder {
            schedule: Some("0 0 * * 1-5".into()),
            ..bare
        };
        assert!(good.problem().is_none());
    }

    #[test]
    fn the_preview_lists_the_next_firing_days_from_today() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 9).unwrap(); // a Wednesday
        let next = crate::config_files::schedule_preview(
            "0 0 * * 3",
            Some("2w"),
            Some("2026-12-14"),
            today,
            3,
        )
        .unwrap();
        assert_eq!(next, vec!["2026-12-16", "2026-12-30", "2027-01-13"]);
        assert!(crate::config_files::schedule_preview("bad", None, None, today, 3).is_err());
    }
}
