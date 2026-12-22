//! Hangar's core: agents, their rules and skills, and the checker that applies the rules.
//! Nothing here knows about the window; the Tauri shell in `src-tauri` calls into it.

pub mod agent;
pub mod local;
pub mod rules;
pub mod skills;
mod starter;
pub mod store;
