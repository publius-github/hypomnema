//! This device's own view choices (the desktop day column's look, the
//! lists' hidden-checked set, the Notes tree width): small UI state that
//! belongs to the machine, not to the vault, and so never syncs.
//!
//! It lives in the app's **private config dir** as `device-prefs.json`,
//! next to `device-id`, and not in the webview's localStorage. WebView2
//! keeps localStorage in a LevelDB log it flushes lazily; the Windows
//! updater ends the process the moment it starts the installer, and the
//! next start drops the torn tail of that log ("Corruption: checksum
//! mismatch") - with it any choice made since, and sometimes older ones.
//! A file written atomically per change survives that.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde_json::{Map, Value};
use tauri::AppHandle;

use crate::error::Result;
use crate::state::app_config_dir;

const PREFS_FILE: &str = "device-prefs.json";

/// Serialises read-modify-write: two quick toggles must not race each
/// other into one lost write.
static LOCK: Mutex<()> = Mutex::new(());

fn prefs_file(config_dir: &Path) -> PathBuf {
    config_dir.join(PREFS_FILE)
}

/// Every stored pref; a missing or unreadable file reads as none, so a
/// damaged file costs the choices, never the start.
pub fn read(config_dir: &Path) -> Map<String, Value> {
    fs::read_to_string(prefs_file(config_dir))
        .ok()
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
        .and_then(|v| match v {
            Value::Object(map) => Some(map),
            _ => None,
        })
        .unwrap_or_default()
}

/// Stores one pref; `null` removes it.
pub fn set(config_dir: &Path, key: &str, value: Value) -> Result<()> {
    let _guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut map = read(config_dir);
    if value.is_null() {
        map.remove(key);
    } else {
        map.insert(key.to_string(), value);
    }
    fs::create_dir_all(config_dir)?;
    let content = serde_json::to_string_pretty(&Value::Object(map))
        .map_err(|e| crate::error::Error::State(format!("device prefs: {e}")))?;
    crate::vault::write_atomic(&prefs_file(config_dir), &content)
}

#[tauri::command]
pub(crate) async fn device_prefs_get(app: AppHandle) -> Result<Map<String, Value>> {
    Ok(read(&app_config_dir(&app)?))
}

#[tauri::command]
pub(crate) async fn device_pref_set(app: AppHandle, key: String, value: Value) -> Result<()> {
    set(&app_config_dir(&app)?, &key, value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hypomnema-prefs-{name}"));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_set_pref_reads_back() {
        let dir = temp_dir("roundtrip");
        set(&dir, "a", json!(true)).unwrap();
        set(&dir, "b", json!([1, 2])).unwrap();
        let map = read(&dir);
        assert_eq!(map.get("a"), Some(&json!(true)));
        assert_eq!(map.get("b"), Some(&json!([1, 2])));
    }

    #[test]
    fn null_removes_a_pref() {
        let dir = temp_dir("remove");
        set(&dir, "a", json!(1)).unwrap();
        set(&dir, "a", Value::Null).unwrap();
        assert!(read(&dir).get("a").is_none());
    }

    #[test]
    fn a_missing_or_damaged_file_reads_as_empty() {
        let dir = temp_dir("damaged");
        assert!(read(&dir).is_empty());
        fs::write(prefs_file(&dir), "{not json").unwrap();
        assert!(read(&dir).is_empty());
        set(&dir, "a", json!(1)).unwrap();
        assert_eq!(read(&dir).get("a"), Some(&json!(1)));
    }

    #[test]
    fn a_missing_config_dir_is_created() {
        let dir = temp_dir("nodir").join("nested");
        set(&dir, "a", json!("x")).unwrap();
        assert_eq!(read(&dir).get("a"), Some(&json!("x")));
    }
}
