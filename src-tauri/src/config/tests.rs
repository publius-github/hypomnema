use super::*;

#[test]
fn defaults_created_when_file_missing() {
    let dir = std::env::temp_dir().join("hypomnema-test-config");
    let _ = fs::remove_dir_all(&dir);
    let path = dir.join("app.yml");

    let (config, error) = AppConfig::load_or_default(&path, &dir);
    assert!(error.is_none());
    assert_eq!(config, AppConfig::default());
    assert!(path.exists());

    let (reloaded, _) = AppConfig::load_or_default(&path, &dir);
    assert_eq!(reloaded, config);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn broken_app_yml_falls_back_to_defaults_with_error() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-broken");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let path = dir.join("app.yml");
    fs::write(&path, "theme: [broken\n").unwrap();

    let (config, error) = AppConfig::load_or_default(&path, &dir);
    assert_eq!(config, AppConfig::default());
    assert!(error.is_some());
    // the broken file is left untouched for the user to fix
    assert_eq!(fs::read_to_string(&path).unwrap(), "theme: [broken\n");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn colors_live_in_their_own_file() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-colors");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let (settings, colors) = (dir.join("app.yml"), dir.join("colors.yml"));
    let mut config = AppConfig {
        grid_columns: 5,
        ..AppConfig::default()
    };
    config.dark.cadence_color_weekly = "#123456".into();
    config.save(&settings).unwrap();
    config.save_part(SyncedPart::Colors, &colors).unwrap();
    let app_yml = fs::read_to_string(&settings).unwrap();
    assert!(app_yml.contains("grid_columns: 5"));
    assert!(!app_yml.contains("cadence_color_weekly"));
    let colors_yml = fs::read_to_string(&colors).unwrap();
    assert!(colors_yml.contains("  cadence_color_weekly: '#123456'"));
    assert!(!colors_yml.contains("grid_columns"));

    let (loaded, error) = AppConfig::load_or_default(&settings, &dir);
    assert!(error.is_none());
    assert_eq!(loaded, config);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn stale_keys_are_dropped_from_app_yml_on_load() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-stale");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let settings = dir.join("app.yml");
    fs::write(
        &settings,
        "grid_columns: 5\ndone_color: '#123456'\nsection_cards: true\n",
    )
    .unwrap();
    let (loaded, _) = AppConfig::load_or_default(&settings, &dir);
    assert_eq!(loaded.grid_columns, 5);
    let raw = fs::read_to_string(&settings).unwrap();
    assert!(raw.contains("grid_columns: 5"));
    assert!(!raw.contains("done_color"));
    assert!(!raw.contains("section_cards"));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn colors_left_in_app_yml_are_ignored() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-legacy-colors");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let settings = dir.join("app.yml");
    fs::write(
        &settings,
        "grid_columns: 5\ncadence_color_weekly: '#123456'\n",
    )
    .unwrap();
    // no colors.yml yet: the defaults, not the stale per-device copy
    let (loaded, error) = AppConfig::load_or_default(&settings, &dir);
    assert!(error.is_none());
    assert_eq!(loaded.grid_columns, 5);
    assert_eq!(loaded.dark, AppConfig::default().dark);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn broken_colors_yml_costs_only_the_colors() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-broken-colors");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let (settings, colors) = (dir.join("app.yml"), dir.join("colors.yml"));
    fs::write(&settings, "grid_columns: 5\n").unwrap();
    fs::write(&colors, "cadence_colors: [not a bool\n").unwrap();
    let (loaded, error) = AppConfig::load_or_default(&settings, &dir);
    assert_eq!(loaded.grid_columns, 5);
    assert_eq!(loaded.cadence_colors, AppConfig::default().cadence_colors);
    assert!(error.unwrap().contains("colors.yml"));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn colors_yml_ignores_keys_that_are_not_colors() {
    let colors: serde_yaml::Mapping =
        serde_yaml::from_str("grid_columns: 9\ndone_color: '#00ff00'\n").unwrap();
    let config = AppConfig::default()
        .with_part(SyncedPart::Colors, &colors)
        .unwrap();
    assert_eq!(config.grid_columns, AppConfig::default().grid_columns);
    assert_eq!(config.dark.done_color, "#00ff00");
}

#[test]
fn each_theme_has_its_own_scheme() {
    let defaults = AppConfig::default();
    assert_ne!(
        defaults.dark.cadence_color_weekly,
        defaults.light.cadence_color_weekly
    );
    let mut config = defaults.clone();
    assert_eq!(config.colors(), &defaults.dark);
    config.theme = "light".into();
    assert_eq!(config.colors(), &defaults.light);
}

#[test]
fn a_partial_light_set_keeps_the_light_defaults() {
    let colors: serde_yaml::Mapping =
        serde_yaml::from_str("light:\n  done_color: '#00ff00'\n").unwrap();
    let config = AppConfig::default()
        .with_part(SyncedPart::Colors, &colors)
        .unwrap();
    assert_eq!(config.light.done_color, "#00ff00");
    assert_eq!(
        config.light.cadence_color_weekly,
        ThemeColors::light().cadence_color_weekly
    );
    assert_eq!(config.dark, ThemeColors::default());
}

#[test]
fn a_retuned_light_default_replaces_the_old_one() {
    // the old shipped hex gives way; a hex picked by hand stays, and the
    // dark set is not touched
    let colors: serde_yaml::Mapping = serde_yaml::from_str(
        "light:\n  cadence_color_exact: '#B41221'\ndark:\n  cadence_color_exact: '#b41221'\n",
    )
    .unwrap();
    let config = AppConfig::default()
        .with_part(SyncedPart::Colors, &colors)
        .unwrap();
    assert_eq!(
        config.light.cadence_color_exact,
        ThemeColors::light().cadence_color_exact
    );
    assert_eq!(config.dark.cadence_color_exact, "#b41221");
    let picked: serde_yaml::Mapping =
        serde_yaml::from_str("light:\n  cadence_color_exact: '#ff0000'\n").unwrap();
    let config = AppConfig::default()
        .with_part(SyncedPart::Colors, &picked)
        .unwrap();
    assert_eq!(config.light.cadence_color_exact, "#ff0000");
}

#[test]
fn a_flat_colors_yml_becomes_the_dark_set_once() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-flat-colors");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let (settings, colors) = (dir.join("app.yml"), dir.join("colors.yml"));
    fs::write(&settings, "grid_columns: 5\n").unwrap();
    fs::write(
        &colors,
        "cadence_colors: false\ncadence_color_weekly: '#123456'\naccent_color: '#abcdef'\n",
    )
    .unwrap();
    let (loaded, error) = AppConfig::load_or_default(&settings, &dir);
    assert!(error.is_none());
    assert!(!loaded.cadence_colors);
    assert_eq!(loaded.dark.cadence_color_weekly, "#123456");
    assert_eq!(loaded.dark.accent_color, "#abcdef");
    assert_eq!(loaded.light, ThemeColors::light());
    let raw = fs::read_to_string(&colors).unwrap();
    let map: serde_yaml::Mapping = serde_yaml::from_str(&raw).unwrap();
    assert!(!map.contains_key("cadence_color_weekly"));
    assert!(map.contains_key("dark") && map.contains_key("light"));
    let (reloaded, _) = AppConfig::load_or_default(&settings, &dir);
    assert_eq!(reloaded, loaded);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn malformed_colors_fall_back_per_theme() {
    let mut config = AppConfig::default();
    config.light.done_color = "green".into();
    config.light.accent_color = "blue".into();
    config.dark.dow_label_color = String::new();
    let config = config.sanitized();
    assert_eq!(config.light.done_color, ThemeColors::light().done_color);
    assert_eq!(config.light.accent_color, "");
    // empty dow label = the secondary tone, not the default hex
    assert_eq!(config.dark.dow_label_color, "");
}

#[test]
fn shared_rules_are_seeded_once_from_an_old_app_yml() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-seed-shared");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let settings = dir.join("app.yml");
    fs::write(
        &settings,
        "grid_columns: 5\nretention_days: 365\ncatchup_days: 30\n",
    )
    .unwrap();
    let (loaded, error) = AppConfig::load_or_default(&settings, &dir);
    assert!(error.is_none());
    assert_eq!((loaded.retention_days, loaded.catchup_days), (365, 30));
    let shared = fs::read_to_string(dir.join("shared.yml")).unwrap();
    assert!(shared.contains("retention_days: 365"));
    assert!(!shared.contains("grid_columns"));
    // and app.yml no longer carries them
    let app_yml = fs::read_to_string(&settings).unwrap();
    assert!(!app_yml.contains("retention_days"));
    assert!(app_yml.contains("grid_columns: 5"));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_device_at_the_defaults_does_not_seed_shared_yml() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-no-seed");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let settings = dir.join("app.yml");
    fs::write(&settings, "grid_columns: 5\n").unwrap();
    let _ = AppConfig::load_or_default(&settings, &dir);
    assert!(!dir.join("shared.yml").exists());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn shared_yml_wins_over_an_old_app_yml() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-shared-wins");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let settings = dir.join("app.yml");
    fs::write(&settings, "retention_days: 7\n").unwrap();
    fs::write(dir.join("shared.yml"), "retention_days: 365\n").unwrap();
    let (loaded, _) = AppConfig::load_or_default(&settings, &dir);
    assert_eq!(loaded.retention_days, 365);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn synced_keys_are_real_fields_and_owned_once() {
    let yaml = serde_yaml::to_value(AppConfig::default()).unwrap();
    let mapping = yaml.as_mapping().unwrap();
    for key in SHARED_KEYS {
        assert!(mapping.contains_key(*key), "unknown shared key '{key}'");
        assert!(!COLOR_KEYS.contains(key), "'{key}' is in both files");
    }
    for key in CARD_KEYS {
        assert!(mapping.contains_key(*key), "unknown card key '{key}'");
        assert!(
            !COLOR_KEYS.contains(key) && !SHARED_KEYS.contains(key),
            "'{key}' is in two files"
        );
    }
    assert!(!mapping
        .keys()
        .any(|k| k.as_str() == Some("sync_card_settings") && is_synced_key(k, true)));
}

#[test]
fn an_old_app_yml_seeds_cards_yml_unless_card_sync_is_off() {
    let dir = std::env::temp_dir().join("hypomnema-test-config-seed-cards");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let settings = dir.join("app.yml");
    fs::write(&settings, "grid_columns: 5\ndone_display: inline\n").unwrap();
    let (loaded, error) = AppConfig::load_or_default(&settings, &dir);
    assert!(error.is_none());
    assert_eq!(loaded.done_display, "inline");
    assert!(fs::read_to_string(dir.join("cards.yml"))
        .unwrap()
        .contains("done_display: inline"));
    assert!(!fs::read_to_string(&settings)
        .unwrap()
        .contains("done_display"));

    fs::remove_file(dir.join("cards.yml")).unwrap();
    fs::write(
        &settings,
        "sync_card_settings: false\ndone_display: inline\n",
    )
    .unwrap();
    let (loaded, _) = AppConfig::load_or_default(&settings, &dir);
    assert_eq!(loaded.done_display, "inline");
    assert!(!dir.join("cards.yml").exists());
    assert!(fs::read_to_string(&settings)
        .unwrap()
        .contains("done_display: inline"));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn color_keys_are_real_fields() {
    let yaml = serde_yaml::to_value(AppConfig::default()).unwrap();
    let mapping = yaml.as_mapping().unwrap();
    for key in COLOR_KEYS {
        assert!(mapping.contains_key(*key), "unknown color key '{key}'");
    }
}

#[test]
fn sanitize_clamps_dangerous_values() {
    let config = AppConfig {
        grid_columns: 0,
        catchup_days: 99_999_999,
        theme: "solarized".into(),
        done_display: "weird".into(),
        dashboard_split: 99,
        section_order: vec!["kb".into(), "typo".into(), "kb".into()],
        section_hidden: vec!["kb".into(), "typo".into(), "kb".into()],
        lists_group_display: "sideways".into(),
        ..AppConfig::default()
    }
    .sanitized();
    assert_eq!(config.section_hidden, vec!["kb"]);
    assert_eq!(config.lists_group_display, "folded");
    assert_eq!(config.grid_columns, 1);
    assert_eq!(config.catchup_days, 365);
    assert_eq!(config.theme, "dark");
    assert_eq!(config.done_display, "inline");
    assert_eq!(config.dashboard_split, 80);
    assert_eq!(
        config.section_order,
        // the missing ones in their default place: journal and history
        // follow kb by default, the rest from dashboard on
        vec![
            "kb",
            "journal",
            "history",
            "tracker",
            "dashboard",
            "days",
            "lists",
            "checklists",
            "upcoming",
            "reminders",
            "calendar",
            "review"
        ]
    );
}

#[test]
fn a_new_section_lands_beside_its_neighbour_in_a_saved_order() {
    // a section order saved before Checklists existed
    let saved: Vec<String> = [
        "kb",
        "dashboard",
        "lists",
        "days",
        "upcoming",
        "reminders",
        "calendar",
        "review",
        "journal",
        "history",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    let config = AppConfig {
        section_order: saved,
        ..AppConfig::default()
    }
    .sanitized();
    assert_eq!(
        config.section_order,
        vec![
            "kb",
            "dashboard",
            "lists",
            "checklists",
            "days",
            "upcoming",
            "reminders",
            "calendar",
            "review",
            "journal",
            "history",
            "tracker"
        ]
    );
}

/// AppConfig fields must be mirrored in settings_pairs by hand;
/// this pins the two together so a new field cannot silently skip
/// the settings mirror.
#[test]
fn settings_pairs_covers_every_field() {
    let config = AppConfig::default();
    let yaml = serde_yaml::to_value(&config).unwrap();
    let mapping = yaml.as_mapping().unwrap();
    let pairs = config.settings_pairs();
    for key in mapping.keys() {
        let key = key.as_str().unwrap();
        assert!(
            pairs.iter().any(|(k, _)| *k == key),
            "settings_pairs is missing '{key}'"
        );
    }
    assert_eq!(pairs.len(), mapping.len());
}

#[test]
fn horizon_follows_the_widest_day_grid() {
    let mut config = AppConfig {
        grid_columns: 3,
        days_page_columns: 10,
        ..Default::default()
    };
    assert_eq!(config.horizon_days(), 10);
    config.days_page_columns = 1;
    assert_eq!(config.horizon_days(), 3);
}

#[test]
fn partial_yaml_falls_back_to_defaults() {
    let config: AppConfig = serde_yaml::from_str("theme: light\n").unwrap();
    assert_eq!(config.theme, "light");
    assert_eq!(config.grid_columns, 2);
}

#[test]
fn a_plugin_has_its_left_bar_entry_only_while_it_is_on() {
    let on = AppConfig {
        plugins_enabled: vec!["calories".into(), "Bad Id".into(), "calories".into()],
        section_order: vec!["plugin:calories".into(), "plugin:other".into(), "kb".into()],
        section_hidden: vec!["plugin:calories".into(), "plugin:other".into()],
        ..AppConfig::default()
    }
    .sanitized();
    // the id with a space and the repeat go; the entry of a plugin that
    // is not on goes too, the one that is on keeps its place
    assert_eq!(on.plugins_enabled, vec!["calories"]);
    assert_eq!(on.section_order[..2], ["plugin:calories", "kb"]);
    assert!(!on.section_order.iter().any(|s| s == "plugin:other"));
    assert_eq!(on.section_hidden, vec!["plugin:calories"]);

    // switched on with no place yet: the end of the bar
    let fresh = AppConfig {
        plugins_enabled: vec!["calories".into()],
        ..AppConfig::default()
    }
    .sanitized();
    assert_eq!(
        fresh.section_order.last().map(String::as_str),
        Some("plugin:calories")
    );

    // switched off: nothing of it is left in either list
    let off = AppConfig {
        plugins_enabled: vec![],
        section_order: on.section_order.clone(),
        section_hidden: on.section_hidden.clone(),
        ..AppConfig::default()
    }
    .sanitized();
    assert!(!off.section_order.iter().any(|s| s.starts_with("plugin:")));
    assert!(off.section_hidden.is_empty());
}

#[test]
fn a_hand_edited_rate_threshold_is_held_to_a_percentage() {
    let config = AppConfig {
        habit_rate_threshold: 250,
        ..AppConfig::default()
    };
    assert_eq!(config.sanitized().habit_rate_threshold, 100);
}
