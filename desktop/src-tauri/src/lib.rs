use serde_json::Value;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn find_python_src(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(dir) = std::env::var("DYADICGRAPH_SRC") {
        let p = PathBuf::from(dir);
        if p.join("dyadicgraph").join("__init__.py").exists() {
            return Some(p);
        }
    }

    if let Ok(res) = app.path().resource_dir() {
        for candidate in [res.join("src"), res] {
            if candidate.join("dyadicgraph").join("__init__.py").exists() {
                return Some(candidate);
            }
        }
    }

    let mut roots = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        roots.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            roots.push(parent.to_path_buf());
        }
    }

    for root in roots {
        let mut cur = Some(root.as_path());
        for _ in 0..8 {
            let Some(dir) = cur else { break };
            let candidate = dir.join("src");
            if candidate.join("dyadicgraph").join("__init__.py").exists() {
                return Some(candidate);
            }
            cur = dir.parent();
        }
    }

    None
}

fn spawn_bridge(exe: &str, args: &[&str], src_dir: Option<&PathBuf>) -> std::io::Result<std::process::Child> {
    let mut cmd = Command::new(exe);
    cmd.args(args)
        .args(["-m", "dyadicgraph.bridge"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if let Some(dir) = src_dir {
        let sep = if cfg!(windows) { ";" } else { ":" };
        let existing = std::env::var("PYTHONPATH").unwrap_or_default();
        let combined = if existing.is_empty() {
            dir.to_string_lossy().into_owned()
        } else {
            format!("{}{}{}", dir.to_string_lossy(), sep, existing)
        };
        cmd.env("PYTHONPATH", combined);
    }

    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    cmd.spawn()
}

#[tauri::command]
fn dyadicgraph_call(app: AppHandle, request: Value) -> Result<Value, String> {
    let src_dir = find_python_src(&app);
    let payload = serde_json::to_string(&request).map_err(|e| e.to_string())?;
    let candidates: &[(&str, &[&str])] = &[("python", &[]), ("py", &["-3"]), ("python3", &[])];
    let mut last_err = String::from("Python 3.10+ not found on PATH");

    for (exe, args) in candidates {
        match spawn_bridge(exe, args, src_dir.as_ref()) {
            Ok(mut child) => {
                if let Some(mut stdin) = child.stdin.take() {
                    stdin.write_all(payload.as_bytes()).map_err(|e| e.to_string())?;
                }
                let out = child.wait_with_output().map_err(|e| e.to_string())?;
                let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if stdout.is_empty() {
                    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
                    return Err(if stderr.is_empty() { "empty bridge response".into() } else { stderr });
                }
                let parsed: Value = serde_json::from_str(&stdout).map_err(|e| format!("bad JSON: {e}"))?;
                if parsed.get("ok").and_then(Value::as_bool) == Some(true) {
                    return Ok(parsed.get("data").cloned().unwrap_or(Value::Null));
                }
                return Err(parsed.get("error").and_then(Value::as_str).unwrap_or("dyadicgraph error").into());
            }
            Err(e) => last_err = format!("{exe}: {e}"),
        }
    }

    Err(last_err)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![dyadicgraph_call])
        .run(tauri::generate_context!())
        .expect("failed to start DyadicGraph");
}
