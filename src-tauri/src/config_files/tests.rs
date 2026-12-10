use super::*;
use crate::views::recurring_list;
use std::path::PathBuf;

fn dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("hypomnema-config-{name}"));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

/// The rule at `index` as the file holds it now - what an editor opened
/// on that row would send back as `original`.
fn rule_at(dir: &Path, index: usize) -> RecurringRule {
    let mut errors = Vec::new();
    load_yaml::<RecurringFile>(dir, "recurring.yml", &mut errors)
        .unwrap()
        .tasks
        .remove(index)
}

#[test]
fn schedule_block_times_are_zero_padded_on_write() {
    let dir = dir("block-padding");
    append_schedule_block(
        &dir,
        ScheduleBlock {
            from: "9:00".into(),
            to: "12:5".into(),
            label: "Deep work".into(),
        },
    )
    .unwrap();
    let mut errors = Vec::new();
    let file =
        load_yaml::<crate::reminders::DayScheduleFile>(&dir, "day-schedule.yml", &mut errors)
            .unwrap();
    assert_eq!(file.blocks[0].from, "09:00");
    assert_eq!(file.blocks[0].to, "12:05");
    assert!(append_schedule_block(
        &dir,
        ScheduleBlock {
            from: "25:00".into(),
            to: "26:00".into(),
            label: "Nope".into(),
        },
    )
    .is_err());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn edit_and_delete_config_entries_round_trip() {
    let dir = dir("edit-entries");
    let event = ScheduledEvent {
        date: "2026-09-10".into(),
        title: "dentist".into(),
        time: None,
    };
    append_scheduled(&dir, event.clone()).unwrap();
    let updated = ScheduledEvent {
        date: "2026-09-11".into(),
        title: "dentist moved".into(),
        time: Some("10:00".into()),
    };
    edit_scheduled(&dir, event.clone(), Some(updated.clone())).unwrap();
    assert!(edit_scheduled(&dir, event, None).is_err());
    edit_scheduled(&dir, updated, None).unwrap();
    let mut errors = Vec::new();
    let file = load_yaml::<ScheduledFile>(&dir, "scheduled.yml", &mut errors).unwrap();
    assert!(file.events.is_empty());

    let entry = BirthdayEntry {
        name: "Jane".into(),
        date: "08-30".into(),
        year: None,
    };
    append_birthday(&dir, entry.clone()).unwrap();
    assert!(edit_birthday(
        &dir,
        entry.clone(),
        Some(BirthdayEntry {
            name: "Jane".into(),
            date: "99-99".into(),
            year: None,
        }),
    )
    .is_err());
    edit_birthday(&dir, entry, None).unwrap();
    let file = load_yaml::<BirthdaysFile>(&dir, "birthdays.yml", &mut errors).unwrap();
    assert!(file.birthdays.is_empty());

    append_recurring(
        &dir,
        RecurringRule {
            schedule: "0 0 * * *".into(),
            description: String::new(),
            items: vec!["x".into()],
            threshold: None,
            id: None,
            metrics: vec![],
            every: None,
            from: None,
        },
    )
    .unwrap();
    assert!(edit_recurring(
        &dir,
        0,
        &rule_at(&dir, 0),
        Some(RecurringRule {
            schedule: "bad".into(),
            description: String::new(),
            items: vec!["x".into()],
            threshold: None,
            id: None,
            metrics: vec![],
            every: None,
            from: None,
        }),
    )
    .is_err());
    edit_recurring(
        &dir,
        0,
        &rule_at(&dir, 0),
        Some(RecurringRule {
            schedule: "0 0 * * 1".into(),
            description: "Mondays".into(),
            items: vec!["y".into()],
            threshold: None,
            id: None,
            metrics: vec![],
            every: None,
            from: None,
        }),
    )
    .unwrap();
    assert!(edit_recurring(&dir, 5, &rule_at(&dir, 0), None).is_err());
    let listed = recurring_list(&dir, chrono::Local::now());
    assert_eq!(listed.rules.len(), 1);
    assert_eq!(listed.rules[0].schedule, "0 0 * * 1");
    edit_recurring(&dir, 0, &rule_at(&dir, 0), None).unwrap();
    assert!(recurring_list(&dir, chrono::Local::now()).rules.is_empty());
}

#[test]
fn splice_preserves_comments_and_blank_lines() {
    let dir = dir("splice");
    let original = "# my rules\n\ntasks:\n  # morning block\n  - schedule: \"0 6 * * *\"\n    description: Morning\n    items:\n      - \"water\"\n\n  - schedule: \"0 0 * * 1\"\n    description: Weekly\n    items:\n      - \"review\"\n";
    fs::write(dir.join("recurring.yml"), original).unwrap();

    append_recurring(
        &dir,
        RecurringRule {
            schedule: "0 0 1 * *".into(),
            description: "Monthly".into(),
            items: vec!["bills".into()],
            threshold: None,
            id: None,
            metrics: vec![],
            every: None,
            from: None,
        },
    )
    .unwrap();
    let after = fs::read_to_string(dir.join("recurring.yml")).unwrap();
    assert!(after.starts_with("# my rules\n\ntasks:\n  # morning block\n"));
    assert!(after.contains("Monthly"));

    // editing the middle rule keeps the header comment and the rest
    edit_recurring(
        &dir,
        1,
        &rule_at(&dir, 1),
        Some(RecurringRule {
            schedule: "0 0 * * 2".into(),
            description: "Tuesdays".into(),
            items: vec!["review".into()],
            threshold: None,
            id: None,
            metrics: vec![],
            every: None,
            from: None,
        }),
    )
    .unwrap();
    let after = fs::read_to_string(dir.join("recurring.yml")).unwrap();
    assert!(after.contains("# my rules"));
    assert!(after.contains("# morning block"));
    assert!(after.contains("Tuesdays"));
    assert!(!after.contains("Weekly"));

    edit_recurring(&dir, 2, &rule_at(&dir, 2), None).unwrap();
    let after = fs::read_to_string(dir.join("recurring.yml")).unwrap();
    assert!(!after.contains("Monthly"));
    assert!(after.contains("# morning block"));
    assert_eq!(recurring_list(&dir, chrono::Local::now()).rules.len(), 2);
}

#[test]
fn subfolder_yaml_merges_by_top_level_key() {
    let dir = dir("extras");
    fs::write(dir.join("recurring.yml"), "tasks: []\n").unwrap();
    fs::create_dir_all(dir.join("packs")).unwrap();
    // one pack file may feed several sections at once
    fs::write(
            dir.join("packs").join("work.yml"),
            "tasks:\n  - schedule: \"0 9 * * 1-5\"\n    description: Standup\n    items:\n      - \"standup\"\nevents:\n  - date: 2026-09-10\n    title: \"review\"\n",
        )
        .unwrap();
    fs::write(dir.join("packs").join("notes.txt"), "ignored").unwrap();

    let mut errors = Vec::new();
    let tasks = load_extras::<RecurringFile>(&dir, "tasks", &mut errors);
    assert_eq!(tasks.len(), 1);
    assert_eq!(tasks[0].0, "packs/work.yml");
    assert_eq!(tasks[0].1.tasks[0].description, "Standup");
    let events = load_extras::<ScheduledFile>(&dir, "events", &mut errors);
    assert_eq!(events.len(), 1);
    let bdays = load_extras::<BirthdaysFile>(&dir, "birthdays", &mut errors);
    assert!(bdays.is_empty());
    assert!(errors.is_empty());

    let listed = recurring_list(&dir, chrono::Local::now());
    assert_eq!(listed.rules.len(), 1);
    assert_eq!(listed.rules[0].source, "packs/work.yml");
}

#[test]
fn validate_config_content_catches_schema_cron_and_date_errors() {
    assert!(validate_config_content(
        "recurring.yml",
        "tasks:\n  - schedule: \"0 6 * * *\"\n    items: [\"a\"]\n"
    )
    .is_empty());
    assert_eq!(
        validate_config_content(
            "recurring.yml",
            "tasks:\n  - schedule: \"nope\"\n    items: [\"a\"]\n"
        )
        .len(),
        1
    );
    let broken = validate_config_content("recurring.yml", "tasks: [\n");
    assert_eq!(broken.len(), 1);
    assert!(broken[0].line.is_some());
    assert_eq!(
        validate_config_content(
            "scheduled.yml",
            "events:\n  - date: 2026-15-01\n    title: x\n"
        )
        .len(),
        1
    );
    assert_eq!(
        validate_config_content(
            "birthdays.yml",
            "birthdays:\n  - name: x\n    date: \"31-12\"\n"
        )
        .len(),
        1
    );
    // impossible calendar days fail; 02-29 stays valid (leap years)
    assert_eq!(parse_mmdd("02-30"), None);
    assert_eq!(parse_mmdd("04-31"), None);
    assert_eq!(parse_mmdd("02-29"), Some((2, 29)));
    assert!(validate_config_content("day-schedule.yml", "blocks: []\n").is_empty());
}

#[test]
fn adding_to_an_unreadable_file_refuses_and_leaves_it_alone() {
    let dir = dir("splice-unreadable");
    // a cp1251 comment: fine for a person, not UTF-8
    let raw =
        b"tasks:\n  - schedule: \"0 9 * * *\"\n    items:\n      - \"keep me\" # \xcf\xf0\xe8\n"
            .to_vec();
    fs::write(dir.join("recurring.yml"), &raw).unwrap();
    let rule = RecurringRule {
        schedule: "0 10 * * *".into(),
        description: String::new(),
        items: vec!["new".into()],
        threshold: None,
        id: None,
        metrics: vec![],
        every: None,
        from: None,
    };
    let err = append_recurring(&dir, rule).unwrap_err();
    assert!(err.to_string().contains("recurring.yml"), "{err}");
    assert_eq!(fs::read(dir.join("recurring.yml")).unwrap(), raw);
}

#[test]
fn adding_to_a_missing_file_creates_it() {
    let dir = dir("splice-missing");
    append_birthday(
        &dir,
        BirthdayEntry {
            name: "Ann".into(),
            date: "03-14".into(),
            year: None,
        },
    )
    .unwrap();
    let text = fs::read_to_string(dir.join("birthdays.yml")).unwrap();
    assert!(text.starts_with("birthdays:\n"), "{text}");
    assert!(text.contains("Ann"));
}

#[test]
fn an_edit_on_a_rule_that_moved_writes_nothing() {
    let dir = dir("stale-index");
    // the editor was opened on B, the second of [A, B]...
    fs::write(
        dir.join("recurring.yml"),
        "tasks:\n  - schedule: \"0 9 * * *\"\n    items: [\"A\"]\n  - schedule: \"0 9 * * *\"\n    items: [\"B\"]\n",
    )
    .unwrap();
    let opened = rule_at(&dir, 1);
    // ...then a sync pass removed A: index 1 is now C
    let moved = "tasks:\n  - schedule: \"0 9 * * *\"\n    items: [\"B\"]\n  - schedule: \"0 9 * * *\"\n    items: [\"C\"]\n";
    fs::write(dir.join("recurring.yml"), moved).unwrap();
    let edited = RecurringRule {
        items: vec!["B edited".into()],
        ..opened.clone()
    };
    let err = edit_recurring(&dir, 1, &opened, Some(edited)).unwrap_err();
    assert!(err.to_string().contains("changed since"), "{err}");
    assert!(edit_recurring(&dir, 1, &opened, None).is_err());
    assert_eq!(
        fs::read_to_string(dir.join("recurring.yml")).unwrap(),
        moved
    );
}

#[test]
fn reminder_edits_check_the_item_they_were_opened_on() {
    let dir = dir("stale-reminders");
    fs::write(
        dir.join("weekly-focus.yml"),
        "phrases:\n  - \"one\"\n  - \"two\"\n",
    )
    .unwrap();
    assert!(edit_focus_phrase(&dir, 1, "one", None).is_err());
    edit_focus_phrase(&dir, 1, "two", Some("deux".into())).unwrap();
    assert!(fs::read_to_string(dir.join("weekly-focus.yml"))
        .unwrap()
        .contains("deux"));

    let reminder = DayReminder {
        day_type: "workday".into(),
        schedule: None,
        every: None,
        from: None,
        text: "stand-up".into(),
    };
    append_day_reminder(&dir, reminder.clone()).unwrap();
    let other = DayReminder {
        text: "other".into(),
        ..reminder.clone()
    };
    assert!(edit_day_reminder(&dir, 0, &other, None).is_err());
    edit_day_reminder(&dir, 0, &reminder, None).unwrap();

    // the view sees blocks zero-padded; a hand-written "9:00" still matches
    fs::write(
        dir.join("day-schedule.yml"),
        "blocks:\n  - from: \"9:00\"\n    to: \"12:00\"\n    label: Deep work\n",
    )
    .unwrap();
    let shown = ScheduleBlock {
        from: "09:00".into(),
        to: "12:00".into(),
        label: "Deep work".into(),
    };
    let wrong = ScheduleBlock {
        label: "Email".into(),
        ..shown.clone()
    };
    assert!(edit_schedule_block(&dir, 0, &wrong, None).is_err());
    edit_schedule_block(&dir, 0, &shown, None).unwrap();
    assert!(!fs::read_to_string(dir.join("day-schedule.yml"))
        .unwrap()
        .contains("Deep work"));
}

fn thinned(every: Option<&str>, from: Option<&str>) -> RecurringRule {
    RecurringRule {
        schedule: "0 0 * * 1".into(),
        description: String::new(),
        items: vec!["x".into()],
        threshold: None,
        id: None,
        metrics: vec![],
        every: every.map(Into::into),
        from: from.map(Into::into),
    }
}

fn day(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
}

#[test]
fn every_two_weeks_counts_from_the_week_of_from() {
    // 2026-12-07 is a Monday
    let rule = thinned(Some("2w"), Some("2026-12-09"));
    assert!(rule.fires_on(day("2026-12-07")));
    assert!(rule.fires_on(day("2026-12-13"))); // same week (Sunday)
    assert!(!rule.fires_on(day("2026-12-14")));
    assert!(rule.fires_on(day("2026-12-21")));
    assert!(rule.fires_on(day("2026-11-23"))); // before the anchor too
    assert!(!rule.fires_on(day("2026-11-30")));
}

#[test]
fn every_three_months_counts_from_the_month_of_from() {
    let rule = thinned(Some("3m"), Some("2026-02-15"));
    assert!(rule.fires_on(day("2026-02-01")));
    assert!(!rule.fires_on(day("2026-03-31")));
    assert!(rule.fires_on(day("2026-05-10")));
    assert!(rule.fires_on(day("2025-11-30")));
    assert!(!rule.fires_on(day("2025-12-01")));
}

#[test]
fn a_rule_without_every_thins_nothing_and_a_bad_one_is_refused() {
    assert!(thinned(None, None).fires_on(day("2026-12-14")));
    assert!(thinned(Some("1w"), None).fires_on(day("2026-12-14")));
    for bad in ["w", "0w", "2x", "2", "99m", "-1w"] {
        assert!(thinned(Some(bad), None).every_problem().is_some(), "{bad}");
    }
    assert!(thinned(Some("2w"), Some("soon")).every_problem().is_some());
    assert!(thinned(Some("2w"), Some("2026-12-09"))
        .every_problem()
        .is_none());
}

#[test]
fn every_and_from_survive_an_add_and_move_the_rule_key() {
    let dir = dir("every-roundtrip");
    let rule = thinned(Some("2w"), Some("2026-12-09"));
    append_recurring(&dir, rule.clone()).unwrap();
    assert_eq!(rule_at(&dir, 0), rule);
    let plain = thinned(None, None);
    assert_ne!(
        crate::engine::recurring_rule_key(&rule, "x"),
        crate::engine::recurring_rule_key(&plain, "x")
    );
    assert!(append_recurring(&dir, thinned(Some("zz"), None)).is_err());
}

#[test]
fn croner_takes_the_nth_weekday_patterns_the_builder_emits() {
    use chrono::TimeZone;
    let from = chrono::Local
        .with_ymd_and_hms(2026, 12, 1, 0, 0, 0)
        .unwrap();
    for (pattern, first) in [
        ("0 0 * * 1#1", "2026-12-07"),
        ("0 0 * * 1#1,1#3,5#2", "2026-12-07"),
        ("0 0 * * 5L", "2026-12-25"),
        ("0 0 * * 1#2,5L", "2026-12-14"),
    ] {
        let cron = Cron::new(pattern).parse().unwrap();
        let next = cron.find_next_occurrence(&from, false).unwrap();
        assert_eq!(next.format("%Y-%m-%d").to_string(), first, "{pattern}");
    }
}
