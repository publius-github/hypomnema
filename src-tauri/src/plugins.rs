//! Plugins (spike): the `hyplugin://` scheme that serves a plugin's
//! files to its sandboxed iframe, and the one storage command the
//! iframe's messages end up in.
//!
//! A plugin is a folder under `plugins/` in the repository, shipped in
//! the installer as a resource. The scheme reads only inside that
//! folder; the storage command writes only inside
//! `.hypomnema/plugins-data/<id>/` of the open vault.

use std::path::{Component, Path, PathBuf};

use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, State};

use crate::error::{Error, Result};
use crate::state::{AppState, LockOrRecover};
use crate::vault::{self, WORK_DIR};

/// What a plugin's page may do: run its own scripts and styles, nothing
/// else - no network, no frames, no `eval`. The scheme source is spelled
/// both ways because WebView2 serves a custom scheme as
/// `http://<scheme>.localhost` while the other platforms keep `<scheme>:`.
const PLUGIN_CSP: &str = "default-src 'none'; \
    script-src hyplugin: http://hyplugin.localhost; \
    style-src hyplugin: http://hyplugin.localhost 'unsafe-inline'; \
    img-src hyplugin: http://hyplugin.localhost data:";

/// Where the plugin folders are: the repository's `plugins/` in a dev
/// build, the bundled resource folder otherwise.
fn plugins_root(app: &AppHandle) -> Option<PathBuf> {
    let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("plugins");
    if cfg!(debug_assertions) && dev.is_dir() {
        return Some(dev);
    }
    app.path().resource_dir().ok().map(|d| d.join("plugins"))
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

/// The `hyplugin://<id>/<file>` handler.
pub fn serve(app: &AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let not_found = || reply(StatusCode::NOT_FOUND, "text/plain", b"not found".to_vec());
    let Some(root) = plugins_root(app) else {
        return not_found();
    };
    let Some(rel) = plain_relative(request.uri().path().trim_start_matches('/')) else {
        return not_found();
    };
    let file = root.join(rel);
    // a symlink inside the folder must not lead out of it
    let inside = match (file.canonicalize(), root.canonicalize()) {
        (Ok(f), Ok(r)) => f.starts_with(r),
        _ => false,
    };
    if !inside {
        return not_found();
    }
    match std::fs::read(&file) {
        Ok(bytes) => reply(StatusCode::OK, mime_of(&file), bytes),
        Err(_) => not_found(),
    }
}

/// Writes a text file under `.hypomnema/plugins-data/<id>/` of the open
/// vault. `id` and `path` are checked as plain names; the file is
/// written atomically.
#[tauri::command]
pub(crate) async fn plugin_storage_write(
    state: State<'_, AppState>,
    id: String,
    path: String,
    content: String,
) -> Result<()> {
    let id_ok = !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_');
    let rel = plain_relative(&path);
    let (true, Some(rel)) = (id_ok, rel) else {
        return Err(Error::State("invalid plugin storage path".into()));
    };
    let root = {
        let guard = state.vault.lock_or_recover();
        guard.as_ref().ok_or(Error::NoVault)?.root.clone()
    };
    let target = root
        .join(WORK_DIR)
        .join("plugins-data")
        .join(id)
        .join(rel);
    if let Some(dir) = target.parent() {
        std::fs::create_dir_all(dir)?;
    }
    vault::write_atomic(&target, &content)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_relative_takes_plain_names_only() {
        assert_eq!(plain_relative("a/b.js"), Some(PathBuf::from("a").join("b.js")));
        for bad in ["", "/", "../x", "a/../b", "a//b", "C:/x", "a\\b", "a/./b", "./a"] {
            assert_eq!(plain_relative(bad), None, "{bad}");
        }
    }
}
