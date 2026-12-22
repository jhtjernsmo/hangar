//! Tauri shell: opens the window and exposes Hangar's core to the UI.

use std::path::PathBuf;
use std::sync::Mutex;

use hangar_core::agent::Agent;
use hangar_core::skills::{self, Skill};
use hangar_core::store::Store;
use tauri::{Manager, State};

pub struct AppState {
    store: Store,
    /// The skill library, read once at start and again on `reload_skills`.
    skills: Mutex<Vec<Skill>>,
}

/// The person's `.claude` folder, where Claude Code keeps skills and plugins.
fn claude_dir() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(|h| PathBuf::from(h).join(".claude")).filter(|p| p.is_dir())
}

#[tauri::command]
fn list_agents(state: State<AppState>) -> Result<Vec<Agent>, String> {
    state.store.load()
}

#[tauri::command]
fn save_agent(state: State<AppState>, agent: Agent) -> Result<Vec<Agent>, String> {
    state.store.upsert(agent)
}

#[tauri::command]
fn delete_agent(state: State<AppState>, id: String) -> Result<Vec<Agent>, String> {
    state.store.remove(&id)
}

#[tauri::command]
fn list_skills(state: State<AppState>) -> Vec<Skill> {
    state.skills.lock().expect("skills lock").clone()
}

#[tauri::command]
fn reload_skills(state: State<AppState>) -> Vec<Skill> {
    let fresh = skills::library(claude_dir().as_deref());
    *state.skills.lock().expect("skills lock") = fresh.clone();
    fresh
}

#[tauri::command]
fn read_skill(state: State<AppState>, id: String) -> Result<String, String> {
    let all = state.skills.lock().expect("skills lock");
    let skill = all.iter().find(|s| s.id == id).ok_or("That skill is no longer installed.")?;
    skills::read(skill)
}

#[tauri::command]
async fn pick_folder() -> Option<String> {
    rfd::AsyncFileDialog::new().set_title("Folder the agent works in").pick_folder().await.map(|f| f.path().to_string_lossy().into_owned())
}

/// Asks a local model server which models it has. Tries Ollama's list first, then the OpenAI-style one.
#[tauri::command]
async fn list_local_models(base_url: String) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let agent: ureq::Agent = ureq::Agent::config_builder().timeout_global(Some(std::time::Duration::from_secs(4))).build().into();
        let mut reached = false;
        for url in hangar_core::local::list_urls(&base_url) {
            let Ok(mut res) = agent.get(&url).call() else { continue };
            reached = true;
            if let Some(names) = res.body_mut().read_to_string().ok().as_deref().and_then(hangar_core::local::parse_model_list) {
                return Ok(names);
            }
        }
        Err(if reached {
            "The server answered, but not with a list of models. Type the model name instead.".into()
        } else {
            format!("Nothing answered at {base_url}. Start Ollama or LM Studio's server, then try again.")
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            app.manage(AppState { store: Store::new(&dir), skills: Mutex::new(skills::library(claude_dir().as_deref())) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![list_agents, save_agent, delete_agent, list_skills, reload_skills, read_skill, pick_folder, list_local_models])
        .run(tauri::generate_context!())
        .expect("error while running Hangar");
}
