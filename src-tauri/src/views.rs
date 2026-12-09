//! Read-side views over the config files: what the Upcoming, Birthdays
//! and Recurring sections render. No generation happens here.

use std::path::Path;

use chrono::{DateTime, Datelike, Duration, Local, Months, NaiveDate};
use croner::Cron;
use rusqlite::Connection;
use serde::Serialize;
use ts_rs::TS;

use crate::config::AppConfig;
use crate::config_files::{
    load_extras, load_yaml, parse_mmdd, BirthdaysFile, ConfigError, RecurringFile, ScheduledFile,
};
use crate::engine::{cadence_of, parse_item, recurring_rule_key, scheduled_rule_key};
use crate::error::Result;

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct RecurringRuleView {
    pub schedule: String,
    pub description: String,
    pub items: Vec<String>,
    /// the rule's own rate alert threshold, percent; None = the default
    /// from config.habit_rate_threshold
    pub threshold: Option<u32>,
    /// the rule's series id (RecurringRule::id), if any
    pub id: Option<String>,
    /// metric ids its tasks ask a value for (RecurringRule::metrics)
    pub metrics: Vec<String>,
    /// the rule's every-N-weeks/months thinning (RecurringRule::every, from)
    pub every: Option<String>,
    pub from: Option<String>,
    /// file the rule lives in, relative to config/; only rules from the
    /// root recurring.yml are editable through the UI
    pub source: String,
    /// "YYYY-MM-DD HH:MM" of the next firing after now, local time; None
    /// for a cron that does not parse or never fires again. The phone
    /// orders the list by it.
    pub next_occurrence: Option<String>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct RecurringResult {
    pub rules: Vec<RecurringRuleView>,
    pub errors: Vec<ConfigError>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct UpcomingEventView {
    pub date: String,
    pub title: String,
    pub time: Option<String>,
    pub source: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct UpcomingResult {
    pub events: Vec<UpcomingEventView>,
    pub errors: Vec<ConfigError>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct BirthdayView {
    pub name: String,
    pub date: String,
    pub year: Option<i32>,
    pub next_occurrence: String,
    #[ts(type = "number")]
    pub days_until: i64,
    pub turns: Option<i32>,
    pub source: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct BirthdaysResult {
    pub birthdays: Vec<BirthdayView>,
    pub errors: Vec<ConfigError>,
}

/// Scheduled events still pending in the Upcoming list: entries whose
/// (rule, period) has not been materialized yet, plus materialized ones
/// whose task is still open - a passed date does not close the item,
/// only checking it done (or deleting it) does.
pub fn upcoming_events(
    conn: &Connection,
    config_dir: &Path,
    today: NaiveDate,
) -> Result<(Vec<UpcomingEventView>, Vec<ConfigError>)> {
    let mut errors = Vec::new();
    let Some(root) = load_yaml::<ScheduledFile>(config_dir, "scheduled.yml", &mut errors) else {
        return Ok((vec![], errors));
    };
    let mut sources: Vec<(String, ScheduledFile)> = vec![("scheduled.yml".into(), root)];
    sources.extend(load_extras::<ScheduledFile>(
        config_dir,
        "events",
        &mut errors,
    ));
    let mut pending = Vec::new();
    for (source, file) in sources {
        for event in file.events {
            let rule_key = scheduled_rule_key(&event);
            let materialized: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM rule_runs WHERE rule_key = ?1 AND period_key = ?2)",
                (&rule_key, &event.date),
                |row| row.get(0),
            )?;
            let still_open = materialized
                && conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM tasks
                                   WHERE rule_key = ?1 AND period_key = ?2
                                     AND archived_at IS NULL AND parent_task_id IS NULL
                                     AND status NOT IN ('done', 'dropped'))",
                    (&rule_key, &event.date),
                    |row| row.get(0),
                )?;
            if !materialized || still_open {
                // shown and sorted as a zero-padded string like the
                // engine stores it; an unpadded YAML date stays readable
                let date = NaiveDate::parse_from_str(&event.date, "%Y-%m-%d")
                    .map(|d| d.format("%Y-%m-%d").to_string())
                    .unwrap_or(event.date);
                pending.push(UpcomingEventView {
                    date,
                    title: event.title,
                    time: event.time,
                    source: source.clone(),
                });
            }
        }
    }
    // Dated manual list tasks count as one-off events too: they show
    // here read-only (the task dialog is where they are edited) and
    // disappear once done, like a materialized event. Priority pins are
    // excluded - their today-date is an artifact of starring.
    let mut stmt = conn.prepare(
        "SELECT t.scheduled_date, t.title, t.time, l.name
         FROM tasks t JOIN lists l ON l.id = t.list_id
         WHERE t.origin = 'manual' AND t.archived_at IS NULL
           AND t.parent_task_id IS NULL AND t.status NOT IN ('done', 'dropped')
           AND t.priority = 0 AND t.scheduled_date >= ?1",
    )?;
    let list_tasks = stmt
        .query_map([today.format("%Y-%m-%d").to_string()], |row| {
            Ok(UpcomingEventView {
                date: row.get(0)?,
                title: row.get(1)?,
                time: row.get(2)?,
                source: format!("list \"{}\"", row.get::<_, String>(3)?),
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    pending.extend(list_tasks);
    pending.sort_by(|a, b| a.date.cmp(&b.date));
    Ok((pending, errors))
}

fn next_birthday_occurrence(month: u32, day: u32, today: NaiveDate) -> Option<NaiveDate> {
    for year in [today.year(), today.year() + 1] {
        let occurrence = crate::config_files::birthday_occurrence(year, month, day)?;
        if occurrence >= today {
            return Some(occurrence);
        }
    }
    None
}

/// All birthday entries with their next occurrence, sorted by it.
pub fn birthdays_list(config_dir: &Path, today: NaiveDate) -> BirthdaysResult {
    let mut errors = Vec::new();
    let root =
        load_yaml::<BirthdaysFile>(config_dir, "birthdays.yml", &mut errors).unwrap_or_default();
    let mut sources: Vec<(String, BirthdaysFile)> = vec![("birthdays.yml".into(), root)];
    sources.extend(load_extras::<BirthdaysFile>(
        config_dir,
        "birthdays",
        &mut errors,
    ));
    let mut birthdays = Vec::new();
    for (source, file) in sources {
        for entry in file.birthdays {
            let occurrence =
                parse_mmdd(&entry.date).and_then(|(m, d)| next_birthday_occurrence(m, d, today));
            let Some(occurrence) = occurrence else {
                errors.push(ConfigError {
                    file: source.clone(),
                    line: None,
                    message: format!("entry '{}': invalid date '{}'", entry.name, entry.date),
                });
                continue;
            };
            birthdays.push(BirthdayView {
                turns: entry.year.map(|y| occurrence.year() - y),
                next_occurrence: occurrence.format("%Y-%m-%d").to_string(),
                days_until: (occurrence - today).num_days(),
                name: entry.name,
                date: entry.date,
                year: entry.year,
                source: source.clone(),
            });
        }
    }
    birthdays.sort_by(|a, b| a.next_occurrence.cmp(&b.next_occurrence));
    BirthdaysResult { birthdays, errors }
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct OutlookEvent {
    pub date: String,
    pub title: String,
    /// "daily" | "weekly" | "monthly" | "yearly" | "date" | "birthday"
    pub kind: String,
}

/// A display label for the day-of-week field of a cron schedule, when
/// the rule pins concrete weekdays ("0 9 * * SAT#1" -> "SAT#1",
/// "0 9 * * 1-5" -> "MON-FRI"). Wildcards and steps return None, and so
/// does a schedule that also restricts the day-of-month: cron ORs the
/// two fields, so such a rule fires on other weekdays too and a weekday
/// marker would lie.
pub(crate) fn weekday_label(schedule: &str) -> Option<String> {
    let fields: Vec<&str> = schedule.split_whitespace().collect();
    let field = *fields.last()?;
    let unrestricted = |f: &str| f == "*" || f == "?";
    let dom_unrestricted = if fields.len() >= 3 {
        unrestricted(fields[fields.len() - 3])
    } else {
        true
    };
    // a rule free on both day fields fires every day: the EVERYDAY
    // marker (display gated by config.cron_weekday_labels)
    if unrestricted(field) {
        return dom_unrestricted.then(|| "EVERYDAY".to_string());
    }
    if field.contains('*') || field.is_empty() {
        return None;
    }
    if !dom_unrestricted {
        return None;
    }
    fn map_days(part: &str) -> String {
        const NAMES: [&str; 8] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
        let mut out = String::new();
        for token in part.split_inclusive([',', '-', '/']) {
            let (name, sep) = match token.char_indices().last() {
                Some((i, c)) if matches!(c, ',' | '-' | '/') => (&token[..i], Some(c)),
                _ => (token, None),
            };
            match name.parse::<usize>() {
                Ok(n) if n < NAMES.len() => out.push_str(NAMES[n]),
                _ => out.push_str(&name.to_uppercase()),
            }
            if let Some(c) = sep {
                out.push(c);
            }
        }
        out
    }
    // "SAT#1" / "6#1": keep the crontab spelling with the '#'
    let (days, nth) = match field.split_once('#') {
        Some((days, nth)) => (days, Some(nth)),
        None => (field, None),
    };
    let mut label = map_days(days);
    if let Some(nth) = nth {
        label.push('#');
        label.push_str(nth);
    }
    Some(label)
}

/// Calendar projection: occurrences that lie beyond the grid horizon
/// (so no task exists yet) but inside the per-cadence outlook window
/// from the config. Nothing is generated; this is a read-only preview.
pub fn calendar_outlook(
    config_dir: &Path,
    config: &AppConfig,
    from: NaiveDate,
    to: NaiveDate,
    now: DateTime<Local>,
) -> Vec<OutlookEvent> {
    let today = now.date_naive();
    // dates up to the horizon are materialized as real tasks and would
    // show twice; the projection starts right after it
    let horizon = today + Duration::days(i64::from(config.horizon_days()) - 1);
    let add_months = |months: u32| {
        today
            .checked_add_months(Months::new(months))
            .unwrap_or(today)
    };
    let mut events = Vec::new();
    // Deliberately not returned: every load error possible here is also
    // raised by the engine pass (same files, same loaders) and reaches
    // the UI through the config-errors banner; the projection just
    // skips what it cannot read.
    let mut errors = Vec::new();

    let mut recurring: Vec<(String, RecurringFile)> = Vec::new();
    if let Some(root) = load_yaml::<RecurringFile>(config_dir, "recurring.yml", &mut errors) {
        recurring.push(("recurring.yml".into(), root));
    }
    recurring.extend(load_extras::<RecurringFile>(
        config_dir,
        "tasks",
        &mut errors,
    ));
    {
        for rule in recurring.iter().flat_map(|(_, f)| f.tasks.iter()) {
            let Ok(cron) = Cron::new(&rule.schedule).parse() else {
                continue;
            };
            let cadence = cadence_of(&cron, now, config);
            // rules pinned to concrete weekdays carry a [SAT#1]-style
            // marker so a projected entry says which weekday rule it is
            let dow = if config.cron_weekday_labels {
                weekday_label(&rule.schedule)
            } else {
                None
            };
            let cap = match cadence {
                "daily" => today + Duration::days(i64::from(config.calendar_daily_days)),
                "weekly" => today + Duration::days(i64::from(config.calendar_weekly_weeks) * 7),
                "monthly" => add_months(config.calendar_monthly_months),
                _ => add_months(config.calendar_yearly_years * 12),
            };
            let end = cap.min(to);
            let mut cursor = now;
            // runaway guard: a multi-firings-per-day cron over the
            // widest 366-day window stays well under this
            for _ in 0..5000 {
                let Ok(firing) = cron.find_next_occurrence(&cursor, false) else {
                    break;
                };
                cursor = firing;
                let date = firing.date_naive();
                if date > end {
                    break;
                }
                if date <= horizon || date < from || !rule.fires_on(date) {
                    continue;
                }
                let date_str = date.format("%Y-%m-%d").to_string();
                for item in &rule.items {
                    let (_, title) = parse_item(item);
                    let title = match &dow {
                        Some(label) => format!("[{label}] {title}"),
                        None => title,
                    };
                    events.push(OutlookEvent {
                        date: date_str.clone(),
                        title,
                        kind: cadence.to_string(),
                    });
                }
            }
        }
    }

    let dates_cap = add_months(config.calendar_dates_years * 12);
    let mut scheduled: Vec<(String, ScheduledFile)> = Vec::new();
    if let Some(root) = load_yaml::<ScheduledFile>(config_dir, "scheduled.yml", &mut errors) {
        scheduled.push(("scheduled.yml".into(), root));
    }
    scheduled.extend(load_extras::<ScheduledFile>(
        config_dir,
        "events",
        &mut errors,
    ));
    {
        for event in scheduled.iter().flat_map(|(_, f)| f.events.iter()) {
            let Ok(date) = NaiveDate::parse_from_str(&event.date, "%Y-%m-%d") else {
                continue;
            };
            if date > horizon && date >= from && date <= to.min(dates_cap) {
                let (_, title) = parse_item(&event.title);
                events.push(OutlookEvent {
                    date: date.format("%Y-%m-%d").to_string(),
                    title,
                    kind: "date".into(),
                });
            }
        }
    }

    let mut bdays: Vec<(String, BirthdaysFile)> = Vec::new();
    if let Some(root) = load_yaml::<BirthdaysFile>(config_dir, "birthdays.yml", &mut errors) {
        bdays.push(("birthdays.yml".into(), root));
    }
    bdays.extend(load_extras::<BirthdaysFile>(
        config_dir,
        "birthdays",
        &mut errors,
    ));
    {
        for entry in bdays.iter().flat_map(|(_, f)| f.birthdays.iter()) {
            let Some((month, day)) = parse_mmdd(&entry.date) else {
                continue;
            };
            for year in today.year()..=to.year() {
                let occurrence = crate::config_files::birthday_occurrence(year, month, day);
                let Some(occurrence) = occurrence else {
                    continue;
                };
                if occurrence > horizon && occurrence >= from && occurrence <= to.min(dates_cap) {
                    let title = crate::config_files::birthday_title(&entry.name, entry.year, year);
                    events.push(OutlookEvent {
                        date: occurrence.format("%Y-%m-%d").to_string(),
                        title,
                        kind: "birthday".into(),
                    });
                }
            }
        }
    }

    events.sort_by(|a, b| a.date.cmp(&b.date).then(a.title.cmp(&b.title)));
    events
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct DailyStreak {
    pub title: String,
    #[ts(type = "number")]
    pub streak: u32,
    pub done_today: bool,
    /// The rule's newest instances (up to the requested count), oldest
    /// first: the History's per-rule strip of done / not-done marks.
    pub recent: Vec<StreakDay>,
}

/// One instance of a daily rule in `DailyStreak::recent`.
#[derive(Debug, Clone, Serialize, TS, PartialEq, Eq)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct StreakDay {
    pub date: String,
    pub status: String,
}

/// Current done-streak per daily recurring rule: consecutive done
/// instances counted from the newest backwards. Instances, not calendar
/// days, so a MON-FRI daily is not broken by the weekend. Today's
/// still-open instance neither counts nor breaks the streak. Retention
/// pruning caps how far back a streak can reach. `recent` caps
/// `DailyStreak::recent`.
pub fn daily_streaks(
    conn: &Connection,
    today: NaiveDate,
    recent: usize,
) -> Result<Vec<DailyStreak>> {
    let today_str = today.format("%Y-%m-%d").to_string();
    let mut stmt = conn.prepare(
        "SELECT rule_key, title, scheduled_date, status FROM tasks
         WHERE origin = 'recurring' AND cadence = 'daily'
           AND archived_at IS NULL AND parent_task_id IS NULL
           AND rule_key IS NOT NULL AND scheduled_date IS NOT NULL
           AND scheduled_date <= ?1
         ORDER BY rule_key, scheduled_date DESC",
    )?;
    let rows = stmt.query_map([&today_str], |row| {
        Ok((
            row.get::<_, String>("rule_key")?,
            row.get::<_, String>("title")?,
            row.get::<_, String>("scheduled_date")?,
            row.get::<_, String>("status")?,
        ))
    })?;
    let mut out: Vec<DailyStreak> = Vec::new();
    // (rule_key, accumulator, streak already broken)
    let mut current: Option<(String, DailyStreak, bool)> = None;
    for row in rows {
        let (rule, title, date, status) = row?;
        if current
            .as_ref()
            .map(|(key, _, _)| key != &rule)
            .unwrap_or(true)
        {
            if let Some((_, streak, _)) = current.take() {
                out.push(streak);
            }
            // the newest instance carries the current config title
            current = Some((
                rule,
                DailyStreak {
                    title,
                    streak: 0,
                    done_today: false,
                    recent: Vec::new(),
                },
                false,
            ));
        }
        let (_, acc, broken) = current.as_mut().expect("just set");
        let done = status == "done";
        if acc.recent.len() < recent {
            acc.recent.push(StreakDay {
                date: date.clone(),
                status: status.clone(),
            });
        }
        if date == today_str {
            acc.done_today = done;
            if done {
                acc.streak += 1;
            }
            continue;
        }
        if *broken {
            continue;
        }
        if done {
            acc.streak += 1;
        } else {
            *broken = true;
        }
    }
    if let Some((_, streak, _)) = current.take() {
        out.push(streak);
    }
    for streak in &mut out {
        streak.recent.reverse();
    }
    out.sort_by(|a, b| b.streak.cmp(&a.streak).then(a.title.cmp(&b.title)));
    Ok(out)
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct HabitRate {
    pub rule_key: String,
    #[ts(type = "number")]
    pub done: u32,
    /// settled instances counted, the rate's denominator
    #[ts(type = "number")]
    pub total: u32,
    /// done share in whole percent, rounded down so a rate shown as 80%
    /// is never one that alerts at an 80% threshold
    #[ts(type = "number")]
    pub rate: u32,
    /// effective threshold: the rule's own, else the config default
    #[ts(type = "number")]
    pub threshold: u32,
    /// rate is below the threshold
    pub alert: bool,
}

/// How a recurring instance counts toward a completion rate: Some(true)
/// done (waiting is done on the user's side), Some(false) not done
/// (dropped, or a daily still open after its day - dailies never carry
/// over), None still live work that waits until it is closed. Shared by
/// `habit_rates` and `habit_trends` so the chip and the Tracker agree.
fn settled_done(
    status: &str,
    cadence: Option<&str>,
    day: Option<&str>,
    today: &str,
) -> Option<bool> {
    match status {
        "done" | "waiting" => Some(true),
        "dropped" => Some(false),
        _ if cadence == Some("daily") && day.is_some_and(|d| d < today) => Some(false),
        _ => None,
    }
}

/// Completion rate per recurring rule item (one `rule_key` each), over
/// its newest `habit_rate_window` settled instances. Settled means:
/// done or waiting (done on the user's side) counts as done; dropped
/// counts as not done; a daily instance still open after its day counts
/// as not done too, since dailies never carry over. An open instance of
/// any other cadence is still live work (it carries over as overdue),
/// so it waits until it is closed. Items with fewer than
/// `habit_rate_min_instances` settled instances get no rate.
pub fn habit_rates(
    conn: &Connection,
    config_dir: &Path,
    config: &AppConfig,
    today: NaiveDate,
) -> Result<Vec<HabitRate>> {
    let mut thresholds = std::collections::HashMap::new();
    let mut errors = Vec::new();
    let mut sources = vec![
        load_yaml::<RecurringFile>(config_dir, "recurring.yml", &mut errors).unwrap_or_default(),
    ];
    sources.extend(
        load_extras::<RecurringFile>(config_dir, "tasks", &mut errors)
            .into_iter()
            .map(|(_, file)| file),
    );
    for rule in sources.iter().flat_map(|file| &file.tasks) {
        if let Some(threshold) = rule.threshold {
            for item in &rule.items {
                thresholds.insert(recurring_rule_key(rule, item), threshold.min(100));
            }
        }
    }

    let today_str = today.format("%Y-%m-%d").to_string();
    let mut stmt = conn.prepare(
        "SELECT rule_key, status, cadence,
                COALESCE(origin_date, scheduled_date) AS day
         FROM tasks
         WHERE origin = 'recurring' AND rule_key IS NOT NULL
           AND archived_at IS NULL AND parent_task_id IS NULL
         ORDER BY rule_key, day DESC, created_at DESC, id DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>("rule_key")?,
            row.get::<_, String>("status")?,
            row.get::<_, Option<String>>("cadence")?,
            row.get::<_, Option<String>>("day")?,
        ))
    })?;
    let window = config.habit_rate_window;
    let mut counts: Vec<(String, u32, u32)> = Vec::new();
    for row in rows {
        let (rule_key, status, cadence, day) = row?;
        let Some(done) = settled_done(&status, cadence.as_deref(), day.as_deref(), &today_str)
        else {
            continue;
        };
        if counts
            .last()
            .map(|(key, _, _)| key != &rule_key)
            .unwrap_or(true)
        {
            counts.push((rule_key, 0, 0));
        }
        let (_, hits, total) = counts.last_mut().expect("just pushed");
        if window > 0 && *total >= window {
            continue;
        }
        *total += 1;
        if done {
            *hits += 1;
        }
    }
    Ok(counts
        .into_iter()
        .filter(|(_, _, total)| *total >= config.habit_rate_min_instances.max(1))
        .map(|(rule_key, done, total)| {
            let threshold = thresholds
                .get(&rule_key)
                .copied()
                .unwrap_or(config.habit_rate_threshold);
            HabitRate {
                alert: done * 100 < threshold * total,
                rate: done * 100 / total,
                threshold,
                rule_key,
                done,
                total,
            }
        })
        .collect())
}

/// One period of a completion trend: settled instances whose day falls
/// in it, and how many of them were done. `total` 0 = nothing settled.
#[derive(Debug, Clone, Copy, Default, Serialize, TS, PartialEq, Eq)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct TrendBucket {
    #[ts(type = "number")]
    pub done: u32,
    #[ts(type = "number")]
    pub total: u32,
}

/// One recurring rule item's trend over `HabitTrends::periods`.
#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct RuleTrend {
    /// the series: the rule's `id:` (or `id/N`) when it has one, else
    /// the rule key
    pub rule_key: String,
    /// title of the newest instance, so a renamed item shows its
    /// current name
    pub title: String,
    pub cadence: Option<String>,
    /// one bucket per period, same order as `HabitTrends::periods`
    pub buckets: Vec<TrendBucket>,
    /// the whole range summed
    pub sum: TrendBucket,
}

#[derive(Debug, Serialize, TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct HabitTrends {
    /// first day of each period (Monday of an ISO week, or the 1st of a
    /// month), oldest first; the last one holds today
    pub periods: Vec<String>,
    /// every rule's settled instances together, per period
    pub overall: Vec<TrendBucket>,
    /// rules with at least one settled instance in range, worst rate
    /// over the range first
    pub rules: Vec<RuleTrend>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrendUnit {
    Day,
    Week,
    Month,
}

impl TrendUnit {
    /// The first day of each of the last `count` periods up to and
    /// including today's, oldest first.
    pub(crate) fn starts(self, today: NaiveDate, count: u32) -> Vec<NaiveDate> {
        let current = self.start_of(today);
        (0..count).rev().map(|n| self.back(current, n)).collect()
    }

    pub fn parse(unit: &str) -> Option<Self> {
        match unit {
            "day" => Some(Self::Day),
            "week" => Some(Self::Week),
            "month" => Some(Self::Month),
            _ => None,
        }
    }

    pub(crate) fn start_of(self, day: NaiveDate) -> NaiveDate {
        match self {
            Self::Day => day,
            Self::Week => day - Duration::days(i64::from(day.weekday().num_days_from_monday())),
            Self::Month => day.with_day(1).expect("day 1 exists"),
        }
    }

    pub(crate) fn back(self, start: NaiveDate, n: u32) -> NaiveDate {
        match self {
            Self::Day => start - Duration::days(i64::from(n)),
            Self::Week => start - Duration::weeks(i64::from(n)),
            Self::Month => start - Months::new(n),
        }
    }
}

/// Completion trend of the recurring rules over the last `count`
/// periods up to and including today's, counted the way `habit_rates`
/// counts (`settled_done`), each instance in the period of its own day
/// (origin_date, so a carried-over copy stays where it was due).
///
/// Rows are grouped by series: the rule's `id:` where it has one
/// (`tasks.series`, engine::label_series), else the rule key - so with an
/// id the history runs on through a changed schedule or item text. Live
/// tasks are joined by `habit_log`, the outcomes of settled instances
/// whose task was deleted (db.rs migration 022); an instance present in
/// both (deleted, then put back by Undo) counts once, from its task. A
/// soft-deleted (archived) task counts while it waits for the purge if
/// it was settled, as its log row will after it.
pub fn habit_trends(
    conn: &Connection,
    today: NaiveDate,
    unit: TrendUnit,
    count: u32,
) -> Result<HabitTrends> {
    struct Row {
        group: String,
        title: String,
        cadence: Option<String>,
        day: String,
        /// Some = settled with this outcome, None = still open
        done: Option<bool>,
    }
    let starts = unit.starts(today, count.clamp(1, 260));
    let first = starts[0].format("%Y-%m-%d").to_string();
    let today_str = today.format("%Y-%m-%d").to_string();

    let mut rows: Vec<Row> = Vec::new();
    let mut live: std::collections::HashSet<(String, String)> = std::collections::HashSet::new();
    let mut stmt = conn.prepare(
        "SELECT rule_key, COALESCE(series, rule_key) AS grp, title, status, cadence,
                COALESCE(origin_date, scheduled_date) AS day,
                COALESCE(period_key, origin_date, scheduled_date) AS period,
                archived_at IS NOT NULL AS archived
         FROM tasks
         WHERE origin = 'recurring' AND rule_key IS NOT NULL AND parent_task_id IS NULL
           AND COALESCE(origin_date, scheduled_date) >= ?1
           AND COALESCE(origin_date, scheduled_date) <= ?2",
    )?;
    let task_rows = stmt.query_map([&first, &today_str], |row| {
        Ok((
            row.get::<_, String>("rule_key")?,
            row.get::<_, String>("grp")?,
            row.get::<_, String>("title")?,
            row.get::<_, String>("status")?,
            row.get::<_, Option<String>>("cadence")?,
            row.get::<_, String>("day")?,
            row.get::<_, String>("period")?,
            row.get::<_, bool>("archived")?,
        ))
    })?;
    for row in task_rows {
        let (rule_key, group, title, status, cadence, day, period, archived) = row?;
        live.insert((rule_key, period));
        // an archived open instance was deleted, not missed
        if archived && !matches!(status.as_str(), "done" | "waiting" | "dropped") {
            continue;
        }
        let done = settled_done(&status, cadence.as_deref(), Some(&day), &today_str);
        rows.push(Row {
            group,
            title,
            cadence,
            day,
            done,
        });
    }
    let mut stmt = conn.prepare(
        "SELECT rule_key, period_key, COALESCE(series, rule_key), title, cadence, day, done
         FROM habit_log WHERE day >= ?1 AND day <= ?2",
    )?;
    let log_rows = stmt.query_map([&first, &today_str], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, Option<String>>(4)?,
            row.get::<_, String>(5)?,
            row.get::<_, bool>(6)?,
        ))
    })?;
    for row in log_rows {
        let (rule_key, period, group, title, cadence, day, done) = row?;
        if live.contains(&(rule_key, period)) {
            continue;
        }
        rows.push(Row {
            group,
            title,
            cadence,
            day,
            done: Some(done),
        });
    }
    // per group, newest first: the first row carries the current title
    rows.sort_by(|a, b| a.group.cmp(&b.group).then_with(|| b.day.cmp(&a.day)));

    let mut overall = vec![TrendBucket::default(); starts.len()];
    let mut rules: Vec<RuleTrend> = Vec::new();
    for row in rows {
        if rules
            .last()
            .map(|r| r.rule_key != row.group)
            .unwrap_or(true)
        {
            rules.push(RuleTrend {
                rule_key: row.group.clone(),
                title: row.title.clone(),
                cadence: row.cadence.clone(),
                buckets: vec![TrendBucket::default(); starts.len()],
                sum: TrendBucket::default(),
            });
        }
        let Some(done) = row.done else {
            continue;
        };
        let Ok(date) = NaiveDate::parse_from_str(&row.day, "%Y-%m-%d") else {
            continue;
        };
        let slot = starts.partition_point(|start| *start <= date);
        if slot == 0 {
            continue;
        }
        let rule = rules.last_mut().expect("just pushed");
        for bucket in [
            &mut rule.buckets[slot - 1],
            &mut rule.sum,
            &mut overall[slot - 1],
        ] {
            bucket.total += 1;
            if done {
                bucket.done += 1;
            }
        }
    }
    rules.retain(|rule| rule.sum.total > 0);
    // worst first: a rate is done/total, compared crosswise to stay in
    // integers; ties by title
    rules.sort_by(|a, b| {
        (u64::from(a.sum.done) * u64::from(b.sum.total))
            .cmp(&(u64::from(b.sum.done) * u64::from(a.sum.total)))
            .then_with(|| a.title.cmp(&b.title))
    });
    Ok(HabitTrends {
        periods: starts
            .iter()
            .map(|d| d.format("%Y-%m-%d").to_string())
            .collect(),
        overall,
        rules,
    })
}

/// All recurring rules with cron validation errors surfaced, so the
/// Recurring view shows broken rules next to working ones.
pub fn recurring_list(config_dir: &Path, now: DateTime<Local>) -> RecurringResult {
    let mut errors = Vec::new();
    let root =
        load_yaml::<RecurringFile>(config_dir, "recurring.yml", &mut errors).unwrap_or_default();
    let mut sources: Vec<(String, RecurringFile)> = vec![("recurring.yml".into(), root)];
    sources.extend(load_extras::<RecurringFile>(
        config_dir,
        "tasks",
        &mut errors,
    ));
    let mut rules = Vec::new();
    for (source, file) in sources {
        for (index, rule) in file.tasks.into_iter().enumerate() {
            let next_occurrence = match Cron::new(&rule.schedule).parse() {
                Ok(cron) => {
                    // skip firings the rule's every-N thinning drops
                    let mut cursor = now;
                    let mut next = None;
                    for _ in 0..2000 {
                        let Ok(at) = cron.find_next_occurrence(&cursor, false) else {
                            break;
                        };
                        if rule.fires_on(at.date_naive()) {
                            next = Some(at.format("%Y-%m-%d %H:%M").to_string());
                            break;
                        }
                        cursor = at;
                    }
                    next
                }
                Err(e) => {
                    errors.push(ConfigError {
                        file: source.clone(),
                        line: None,
                        message: format!(
                            "rule {} ('{}'): invalid cron '{}': {e}",
                            index + 1,
                            rule.description,
                            rule.schedule
                        ),
                    });
                    None
                }
            };
            rules.push(RecurringRuleView {
                schedule: rule.schedule,
                description: rule.description,
                items: rule.items,
                threshold: rule.threshold,
                id: rule.id,
                metrics: rule.metrics,
                every: rule.every,
                from: rule.from,
                source: source.clone(),
                next_occurrence,
            });
        }
    }
    RecurringResult { rules, errors }
}

#[cfg(test)]
mod tests;
