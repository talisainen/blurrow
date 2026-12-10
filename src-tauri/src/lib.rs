//! The small native part of Face Blur: reading a photo by its path and saving
//! the result next to it. Everything else (the interface and the blurring)
//! is in the web part, in ../src.

use std::path::{Path, PathBuf};
use tauri::ipc::{InvokeBody, Request, Response};

/// Returns the bytes of a file (the photo that was dropped or opened).
#[tauri::command]
fn read_file(path: String) -> Result<Response, String> {
    std::fs::read(&path)
        .map(Response::new)
        .map_err(|e| format!("{path}: {e}"))
}

/// Saves the JPEG sent in the request body as "<name>_blurred.jpg" next to the
/// original photo (its path is in the `x-source` header). Overwrites without asking.
/// Returns the path that was written.
#[tauri::command]
fn save_blurred(request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(jpeg) = request.body() else {
        return Err("expected the image bytes".into());
    };
    let source = request
        .headers()
        .get("x-source")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .ok_or("missing the original photo's path")?;
    let out = blurred_path(Path::new(&source));
    std::fs::write(&out, jpeg).map_err(|e| format!("{}: {e}", out.display()))?;
    Ok(out.display().to_string())
}

/// A photo given on the command line ("Open with…", or dropped on the program's icon).
#[tauri::command]
fn initial_file() -> Option<String> {
    std::env::args().skip(1).find(|a| Path::new(a).is_file())
}

/// photo.heic → photo_blurred.jpg, in the same folder.
fn blurred_path(source: &Path) -> PathBuf {
    let stem = source.file_stem().unwrap_or_default().to_string_lossy();
    source.with_file_name(format!("{stem}_blurred.jpg"))
}

/// Undoes JavaScript's encodeURIComponent (HTTP headers can only carry ASCII).
fn percent_decode(s: &str) -> String {
    let hex = |c: u8| (c as char).to_digit(16).map(|d| d as u8);
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let (Some(h), Some(l)) = (hex(b[i + 1]), hex(b[i + 2])) {
                out.push(h * 16 + l);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_file, save_blurred, initial_file])
        .run(tauri::generate_context!())
        .expect("error while running Face Blur");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert_eq!(blurred_path(Path::new("/a/IMG_1.HEIC")), PathBuf::from("/a/IMG_1_blurred.jpg"));
        assert_eq!(percent_decode("C%3A%5CФото%20x.jpg"), "C:\\Фото x.jpg");
        assert_eq!(percent_decode("%D0%A4%D0%BE%D1%82%D0%BE"), "Фото");
    }
}
