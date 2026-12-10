//! Plugins: bundled mini-apps that add one page to the left bar.
//!
//! A plugin is a folder under `plugins/` in the repository, shipped in the
//! installer as a resource: a `manifest.json` and the files of a small web
//! page. The page runs in a sandboxed iframe (`PluginPanel.tsx`) and has no
//! way into the app but the host's `postMessage` bridge. This module is the
//! Rust half of it:
//!
//! - the `hyplugin://` scheme that serves a plugin's files to its iframe;
//! - `plugin_list`, which reads the manifests;
//! - four storage commands, the bridge's `storage.*` methods, confined to
//!   `.hypomnema/plugins-data/<id>/` of the open vault and only for a
//!   plugin that is switched on here and declares the `storage` permission.

use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, State};

use crate::error::{Error, Result};
use crate::state::{AppState, LockOrRecover};
use crate::vault;

/// The bridge's version. A plugin whose manifest asks for a newer one is
/// listed with the reason and cannot be switched on.
pub const HOST_API: u32 = 1;

/// Prefix of a plugin's id in `section_order` / `section_hidden`.
pub const SECTION_PREFIX: &str = "plugin:";

/// What a plugin may declare. `storage` is the only one in API 1.
const PERMISSIONS: &[&str] = &["storage", "metrics"];

/// A stored file is text of a kind the app's own files already are.
const STORAGE_EXTENSIONS: &[&str] = &["yml", "yaml", "md", "json", "txt", "csv"];
const MAX_FILE_BYTES: usize = 1 << 20;
const MAX_FILES: usize = 2000;

/// What a plugin's page may do: run its own scripts and styles, nothing
/// else - no network, no frames, no `eval`. The scheme source is spelled
/// both ways because WebView2 serves a custom scheme as
/// `http://<scheme>.localhost` while the other platforms keep `<scheme>:`.
const PLUGIN_CSP: &str = "default-src 'none'; \
    script-src hyplugin: http://hyplugin.localhost; \
    style-src hyplugin: http://hyplugin.localhost 'unsafe-inline'; \
    img-src hyplugin: http://hyplugin.localhost data:";

/// A plugin's id is its folder name: lowercase letters, digits and `-`,
/// starting with a letter or digit.
pub fn is_valid_id(id: &str) -> bool {
    let mut chars = id.chars();
    id.len() <= 40
        && chars
            .next()
            .is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    id: String,
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    version: String,
    api_version: u32,
    #[serde(default = "default_icon")]
    icon: String,
    #[serde(default = "default_entry")]
    entry: String,
    #[serde(default)]
    permissions: Vec<String>,
}

fn default_icon() -> String {
    "grid".into()
}

fn default_entry() -> String {
    "index.html".into()
}

/// One plugin folder as the Plugins tab and the left bar see it. A folder
/// whose manifest is unusable is still listed, with `error` saying why, so
/// a mistake shows up instead of the plugin quietly not being there.
#[derive(Debug, Clone, Serialize, ts_rs::TS)]
#[ts(export, export_to = "../../src/bindings/")]
pub struct PluginInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    pub version: String,
    pub icon: String,
    pub entry: String,
    pub permissions: Vec<String>,
    pub error: Option<String>,
}

impl PluginInfo {
    fn broken(id: &str, error: impl Into<String>) -> Self {
        PluginInfo {
            id: id.to_string(),
            name: id.to_string(),
            description: String::new(),
            version: String::new(),
            icon: default_icon(),
            entry: default_entry(),
            permissions: Vec::new(),
            error: Some(error.into()),
        }
    }
}

/// The plugin files a mobile build carries in its binary (see build.rs);
/// empty on desktop.
mod bundled {
    include!(concat!(env!("OUT_DIR"), "/bundled_plugins.rs"));
}

/// Where the plugin files come from: a folder on disk (the repository's
/// `plugins/` in a dev build, the bundled resource folder in an installed
/// desktop app), or the copy a mobile build carries in its binary -
/// Android keeps an app's resources inside the APK, out of reach of plain
/// file access.
enum Source {
    Dir(PathBuf),
    Embedded(&'static [(&'static str, &'static [u8])]),
}

impl Source {
    fn of(app: &AppHandle) -> Option<Source> {
        if !bundled::FILES.is_empty() {
            return Some(Source::Embedded(bundled::FILES));
        }
        let dev = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("plugins");
        if cfg!(debug_assertions) && dev.is_dir() {
            return Some(Source::Dir(dev));
        }
        app.path()
            .resource_dir()
            .ok()
            .map(|d| Source::Dir(d.join("plugins")))
    }

    /// The bytes of a file by its path under the plugins root
    /// (`calories/index.html`); only plain relative paths, and on disk
    /// only files that really are inside the root, symlinks included.
    fn read(&self, path: &str) -> Option<Vec<u8>> {
        let rel = plain_relative(path)?;
        match self {
            Source::Embedded(files) => {
                let key = rel
                    .components()
                    .map(|c| c.as_os_str().to_string_lossy().into_owned())
                    .collect::<Vec<_>>()
                    .join("/");
                files
                    .iter()
                    .find(|(p, _)| *p == key)
                    .map(|(_, b)| b.to_vec())
            }
            Source::Dir(root) => {
                let file = root.join(rel);
                let inside = match (file.canonicalize(), root.canonicalize()) {
                    (Ok(f), Ok(r)) => f.starts_with(r),
                    _ => false,
                };
                if inside {
                    std::fs::read(&file).ok()
                } else {
                    None
                }
            }
        }
    }

    /// The top-level folder names: the plugins, plus the build's own
    /// folders (`_sdk`), which `scan` skips.
    fn folders(&self) -> Vec<String> {
        let mut out: Vec<String> = match self {
            Source::Embedded(files) => files
                .iter()
                .filter_map(|(p, _)| p.split_once('/').map(|(top, _)| top.to_string()))
                .collect(),
            Source::Dir(root) => std::fs::read_dir(root)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|e| e.path().is_dir())
                .map(|e| e.file_name().to_string_lossy().into_owned())
                .collect(),
        };
        out.sort();
        out.dedup();
        out
    }

    fn scan(&self) -> Vec<PluginInfo> {
        // folders starting with `_` or `.` are the build's own, not plugins
        let mut found: Vec<PluginInfo> = self
            .folders()
            .into_iter()
            .filter(|name| !name.starts_with(['_', '.']))
            .map(|name| read_plugin(self, &name))
            .collect();
        found.sort_by(|a, b| a.id.cmp(&b.id));
        found
    }
}

/// A relative path made of plain names only: no `..`, no root, no drive
/// letter, no backslash, no empty segment. `None` for anything else.
fn plain_relative(path: &str) -> Option<PathBuf> {
    let mut out = PathBuf::new();
    for part in path.split('/') {
        if part.is_empty() || part.contains(['\\', ':']) {
            return None;
        }
        let mut comps = Path::new(part).components();
        match (comps.next(), comps.next()) {
            (Some(Component::Normal(name)), None) => out.push(name),
            _ => return None,
        }
    }
    (!out.as_os_str().is_empty()).then_some(out)
}

/// Reads one plugin folder's manifest and checks it.
fn read_plugin(source: &Source, id: &str) -> PluginInfo {
    if !is_valid_id(id) {
        return PluginInfo::broken(id, "the folder name is not a valid id (a-z, 0-9, -)");
    }
    let raw = match source
        .read(&format!("{id}/manifest.json"))
        .and_then(|b| String::from_utf8(b).ok())
    {
        Some(raw) => raw,
        None => return PluginInfo::broken(id, "manifest.json is missing"),
    };
    let m: Manifest = match serde_json::from_str(&raw) {
        Ok(m) => m,
        Err(e) => return PluginInfo::broken(id, format!("manifest.json: {e}")),
    };
    let problem = if m.id != id {
        Some(format!(
            "the manifest's id \"{}\" is not the folder name",
            m.id
        ))
    } else if m.name.trim().is_empty() {
        Some("the manifest has no name".to_string())
    } else if m.api_version == 0 {
        Some("apiVersion must be 1 or more".to_string())
    } else if m.api_version > HOST_API {
        Some(format!(
            "needs plugin API {}, this Hypomnema has {HOST_API}: update the app",
            m.api_version
        ))
    } else if let Some(p) = m
        .permissions
        .iter()
        .find(|p| !PERMISSIONS.contains(&p.as_str()))
    {
        Some(format!("unknown permission \"{p}\""))
    } else if !m.entry.ends_with(".html") || source.read(&format!("{id}/{}", m.entry)).is_none() {
        Some(format!("the entry page \"{}\" is not there", m.entry))
    } else {
        None
    };
    PluginInfo {
        id: id.to_string(),
        name: m.name.trim().to_string(),
        description: m.description.trim().to_string(),
        version: m.version,
        icon: m.icon,
        entry: m.entry,
        permissions: m.permissions,
        error: problem,
    }
}

/// Every plugin folder under `root`, by id.
#[cfg(test)]
pub fn scan(root: &Path) -> Vec<PluginInfo> {
    Source::Dir(root.to_path_buf()).scan()
}

#[tauri::command]
pub(crate) async fn plugin_list(app: AppHandle) -> Result<Vec<PluginInfo>> {
    Ok(Source::of(&app).map(|s| s.scan()).unwrap_or_default())
}

fn mime_of(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        _ => "application/octet-stream",
    }
}

fn reply(status: StatusCode, mime: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, mime)
        // the sandboxed page has an opaque origin: its module and
        // fetch requests to this scheme are cross-origin
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header("Content-Security-Policy", PLUGIN_CSP)
        .header(header::CACHE_CONTROL, "no-store")
        .body(body)
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

/// The `hyplugin://<id>/<file>` handler: files of the plugin folders only.
pub fn serve(app: &AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let not_found = || reply(StatusCode::NOT_FOUND, "text/plain", b"not found".to_vec());
    let path = request.uri().path().trim_start_matches('/').to_string();
    match Source::of(app).and_then(|s| s.read(&path)) {
        Some(bytes) => reply(StatusCode::OK, mime_of(Path::new(&path)), bytes),
        None => not_found(),
    }
}

fn invalid(what: &str) -> Error {
    Error::State(format!("plugin storage: {what}"))
}

/// A stored file's path under the plugin's folder: plain names, none
/// hidden, one the sync will carry, and an extension from the list.
fn storage_path(path: &str) -> Result<PathBuf> {
    let rel = plain_relative(path).ok_or_else(|| invalid("invalid path"))?;
    let portable = rel.iter().all(|part| {
        part.to_str()
            .is_some_and(|p| !p.starts_with('.') && crate::sync_paths::is_portable_name(p))
    });
    let ext_ok = rel
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| STORAGE_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()));
    if !portable || !ext_ok {
        return Err(invalid("invalid path"));
    }
    Ok(rel)
}

/// `.hypomnema/plugins-data/<id>/` for a plugin that exists in this build,
/// is switched on in this vault's config and declares `storage`.
fn storage_dir(app: &AppHandle, state: &State<'_, AppState>, id: &str) -> Result<PathBuf> {
    let (vault_root, enabled) = {
        let guard = state.vault.lock_or_recover();
        let vault = guard.as_ref().ok_or(Error::NoVault)?;
        (
            vault.root.clone(),
            vault.config.plugins_enabled.iter().any(|p| p == id),
        )
    };
    if !enabled {
        return Err(invalid("the plugin is not switched on"));
    }
    let source = Source::of(app).ok_or_else(|| invalid("no plugins in this build"))?;
    let info = read_plugin(&source, id);
    if info.error.is_some() || !info.permissions.iter().any(|p| p == "storage") {
        return Err(invalid("the plugin has no storage permission"));
    }
    Ok(vault::work_dir(&vault_root).join("plugins-data").join(id))
}

#[tauri::command]
pub(crate) async fn plugin_storage_read(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    path: String,
) -> Result<Option<String>> {
    let file = storage_dir(&app, &state, &id)?.join(storage_path(&path)?);
    match std::fs::read_to_string(&file) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// Number of files under a plugin's folder, to hold it to `MAX_FILES`.
fn count_files(dir: &Path) -> usize {
    std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| {
            let path = e.path();
            if path.is_dir() {
                count_files(&path)
            } else {
                1
            }
        })
        .sum()
}

#[tauri::command]
pub(crate) async fn plugin_storage_write(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    path: String,
    content: String,
) -> Result<()> {
    if content.len() > MAX_FILE_BYTES {
        return Err(invalid("the file is over 1 MiB"));
    }
    let base = storage_dir(&app, &state, &id)?;
    let target = base.join(storage_path(&path)?);
    if !target.exists() && count_files(&base) >= MAX_FILES {
        return Err(invalid("too many files"));
    }
    if let Some(dir) = target.parent() {
        std::fs::create_dir_all(dir)?;
    }
    vault::write_atomic(&target, &content)
}

/// The names in a folder of the plugin's storage ("" = its root), folders
/// with a trailing `/`, sorted; a folder that is not there lists as empty.
#[tauri::command]
pub(crate) async fn plugin_storage_list(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    dir: String,
) -> Result<Vec<String>> {
    let base = storage_dir(&app, &state, &id)?;
    let folder = if dir.is_empty() {
        base
    } else {
        base.join(plain_relative(&dir).ok_or_else(|| invalid("invalid path"))?)
    };
    let mut names: Vec<String> = std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') {
                return None;
            }
            Some(if e.path().is_dir() {
                format!("{name}/")
            } else {
                name
            })
        })
        .collect();
    names.sort();
    Ok(names)
}

#[tauri::command]
pub(crate) async fn plugin_storage_remove(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    path: String,
) -> Result<()> {
    let file = storage_dir(&app, &state, &id)?.join(storage_path(&path)?);
    match std::fs::remove_file(file) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A fresh empty folder under the system temp dir, named for its test.
    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hypomnema-plugins-{name}"));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// A plugins root holding one `calories` folder with this manifest.
    fn plugin_dir(name: &str, manifest: &str) -> PathBuf {
        let root = scratch(name);
        let dir = root.join("calories");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("manifest.json"), manifest).unwrap();
        std::fs::write(dir.join("index.html"), "<html></html>").unwrap();
        root
    }

    const GOOD: &str = r#"{"id":"calories","name":"Calories","apiVersion":1,
        "permissions":["storage"],"icon":"chart"}"#;

    #[test]
    fn plugins_carried_in_the_binary_list_and_serve_like_a_folder() {
        static FILES: &[(&str, &[u8])] = &[
            ("_sdk/sdk.js", b"sdk"),
            ("calories/index.html", b"<html></html>"),
            (
                "calories/manifest.json",
                br#"{"id":"calories","name":"Calories","apiVersion":1,"permissions":["storage"]}"#,
            ),
            ("calories/data/seed.js", b"seed"),
        ];
        let source = Source::Embedded(FILES);
        let found = source.scan();
        assert_eq!(found.len(), 1, "the _sdk folder is not a plugin");
        assert_eq!(found[0].id, "calories");
        assert_eq!(found[0].error, None);
        assert_eq!(
            source.read("calories/data/seed.js").as_deref(),
            Some(&b"seed"[..])
        );
        assert_eq!(source.read("_sdk/sdk.js").as_deref(), Some(&b"sdk"[..]));
        assert_eq!(source.read("calories/../_sdk/sdk.js"), None);
        assert_eq!(source.read("calories/missing.js"), None);
    }

    #[test]
    fn plain_relative_takes_plain_names_only() {
        assert_eq!(
            plain_relative("a/b.js"),
            Some(PathBuf::from("a").join("b.js"))
        );
        for bad in [
            "", "/", "../x", "a/../b", "a//b", "C:/x", "a\\b", "a/./b", "./a",
        ] {
            assert_eq!(plain_relative(bad), None, "{bad}");
        }
    }

    #[test]
    fn ids_are_folder_safe() {
        for good in ["calories", "a1", "food-log", "9lives"] {
            assert!(is_valid_id(good), "{good}");
        }
        for bad in [
            "",
            "-a",
            "_sdk",
            "Calories",
            "a b",
            "a/b",
            "a.b",
            &"x".repeat(41),
        ] {
            assert!(!is_valid_id(bad), "{bad}");
        }
    }

    #[test]
    fn a_good_manifest_reads_with_its_defaults() {
        let dir = plugin_dir("good", GOOD);
        let info = read_plugin(&Source::Dir(dir.clone()), "calories");
        assert_eq!(info.error, None);
        assert_eq!(info.name, "Calories");
        assert_eq!(info.icon, "chart");
        assert_eq!(info.entry, "index.html");
        assert_eq!(info.permissions, vec!["storage"]);
    }

    #[test]
    fn a_bad_manifest_is_listed_with_the_reason() {
        let cases = [
            (
                r#"{"id":"other","name":"X","apiVersion":1}"#,
                "not the folder name",
            ),
            (r#"{"id":"calories","name":" ","apiVersion":1}"#, "no name"),
            (
                r#"{"id":"calories","name":"X","apiVersion":2}"#,
                "update the app",
            ),
            (
                r#"{"id":"calories","name":"X","apiVersion":0}"#,
                "1 or more",
            ),
            (
                r#"{"id":"calories","name":"X","apiVersion":1,"permissions":["net"]}"#,
                "unknown permission",
            ),
            (
                r#"{"id":"calories","name":"X","apiVersion":1,"entry":"../x.html"}"#,
                "not there",
            ),
            (
                r#"{"id":"calories","name":"X","apiVersion":1,"entry":"nope.html"}"#,
                "not there",
            ),
            ("not json", "manifest.json:"),
        ];
        for (i, (manifest, reason)) in cases.into_iter().enumerate() {
            let dir = plugin_dir(&format!("bad-{i}"), manifest);
            let info = read_plugin(&Source::Dir(dir.clone()), "calories");
            let error = info.error.unwrap_or_default();
            assert!(error.contains(reason), "{manifest}: {error}");
        }
    }

    #[test]
    fn scan_lists_plugins_and_skips_the_build_folders() {
        let root = scratch("scan");
        for name in ["zeta", "alpha", "_sdk", ".hidden"] {
            std::fs::create_dir(root.join(name)).unwrap();
        }
        std::fs::write(root.join("loose.txt"), "x").unwrap();
        let found = scan(&root);
        let ids: Vec<&str> = found.iter().map(|p| p.id.as_str()).collect();
        assert_eq!(ids, vec!["alpha", "zeta"]);
        // no manifest in either: listed, with the reason
        assert!(found[0].error.as_deref().unwrap().contains("missing"));
    }

    #[test]
    fn storage_paths_are_plain_visible_text_files() {
        assert!(storage_path("foods.yml").is_ok());
        assert!(storage_path("log/2026-12-05.YAML").is_ok());
        for bad in [
            "../x.yml",
            "a/../x.yml",
            "/x.yml",
            "C:/x.yml",
            ".hidden.yml",
            "a/.x.md",
            "script.js",
            "noext",
            "CON.txt",
            "a\\b.md",
        ] {
            assert!(storage_path(bad).is_err(), "{bad}");
        }
    }
}
