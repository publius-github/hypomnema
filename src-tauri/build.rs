use std::path::{Path, PathBuf};

fn main() {
    embed_plugins();
    tauri_build::build()
}

/// The phone cannot read the installer's resource folder with plain file
/// access (Android keeps it inside the APK), so a mobile build carries the
/// plugin files in the binary: `$OUT_DIR/bundled_plugins.rs` holds every
/// file under `../plugins` as (relative path, bytes). Desktop builds get an
/// empty table and keep reading the resource folder.
fn embed_plugins() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("plugins");
    println!("cargo:rerun-if-changed={}", root.display());
    let target_os = std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let mobile = target_os == "android" || target_os == "ios";
    let mut files = Vec::new();
    if mobile {
        collect(&root, &root, &mut files);
        files.sort();
    }
    let mut out = String::from("pub static FILES: &[(&str, &[u8])] = &[\n");
    for (rel, abs) in &files {
        println!("cargo:rerun-if-changed={}", abs.display());
        out.push_str(&format!(
            "    ({rel:?}, include_bytes!({:?})),\n",
            abs.to_string_lossy()
        ));
    }
    out.push_str("];\n");
    let dest = PathBuf::from(std::env::var("OUT_DIR").unwrap()).join("bundled_plugins.rs");
    std::fs::write(dest, out).unwrap();
}

/// Every file under `dir`, skipping hidden entries, with its path relative
/// to `root` spelled with `/`.
fn collect(root: &Path, dir: &Path, out: &mut Vec<(String, PathBuf)>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        if path.is_dir() {
            collect(root, &path, out);
        } else if let Ok(rel) = path.strip_prefix(root) {
            let rel = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/");
            out.push((rel, path.canonicalize().unwrap_or(path.clone())));
        }
    }
}
