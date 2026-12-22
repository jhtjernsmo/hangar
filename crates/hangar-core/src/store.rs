//! Agents are kept in one JSON file in the app's data folder.

use std::fs;
use std::path::{Path, PathBuf};

use crate::agent::Agent;

pub struct Store {
    path: PathBuf,
}

impl Store {
    pub fn new(dir: &Path) -> Self {
        Store { path: dir.join("agents.json") }
    }

    /// The saved agents. A missing file means none yet; a damaged one is an error, never silently emptied.
    pub fn load(&self) -> Result<Vec<Agent>, String> {
        match fs::read_to_string(&self.path) {
            Ok(text) => serde_json::from_str(&text).map_err(|e| format!("{} is damaged: {e}", self.path.display())),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(e) => Err(format!("Could not read {}: {e}", self.path.display())),
        }
    }

    /// Writes to a temporary file first, so a crash never leaves half a file.
    pub fn save(&self, agents: &[Agent]) -> Result<(), String> {
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
        }
        let tmp = self.path.with_extension("json.tmp");
        let text = serde_json::to_string_pretty(agents).map_err(|e| e.to_string())?;
        fs::write(&tmp, text).map_err(|e| format!("Could not write {}: {e}", tmp.display()))?;
        fs::rename(&tmp, &self.path).map_err(|e| format!("Could not save {}: {e}", self.path.display()))
    }

    /// Adds the agent or replaces the one with the same id.
    pub fn upsert(&self, agent: Agent) -> Result<Vec<Agent>, String> {
        agent.validate()?;
        let mut all = self.load()?;
        match all.iter_mut().find(|a| a.id == agent.id) {
            Some(slot) => *slot = agent,
            None => all.push(agent),
        }
        self.save(&all)?;
        Ok(all)
    }

    pub fn remove(&self, id: &str) -> Result<Vec<Agent>, String> {
        let mut all = self.load()?;
        all.retain(|a| a.id != id);
        self.save(&all)?;
        Ok(all)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::{Effort, Provider};
    use crate::rules::Rules;

    fn agent(id: &str, name: &str) -> Agent {
        Agent {
            id: id.into(),
            name: name.into(),
            model: "claude-sonnet-5-6".into(),
            provider: Provider::Claude,
            effort: Effort::Low,
            folder: "C:\\x".into(),
            rules: Rules::default(),
            skills: vec![],
            instructions: String::new(),
        }
    }

    #[test]
    fn upsert_adds_then_replaces_and_remove_deletes() {
        let tmp = tempfile::tempdir().unwrap();
        let s = Store::new(tmp.path());
        assert!(s.load().unwrap().is_empty());
        s.upsert(agent("a", "One")).unwrap();
        s.upsert(agent("b", "Two")).unwrap();
        let all = s.upsert(agent("a", "One again")).unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(Store::new(tmp.path()).load().unwrap()[0].name, "One again");
        assert_eq!(s.remove("a").unwrap().len(), 1);
    }

    #[test]
    fn a_damaged_file_is_reported_not_wiped() {
        let tmp = tempfile::tempdir().unwrap();
        fs::write(tmp.path().join("agents.json"), "{not json").unwrap();
        let s = Store::new(tmp.path());
        assert!(s.load().unwrap_err().contains("damaged"));
        assert!(s.upsert(agent("a", "One")).is_err());
        assert_eq!(fs::read_to_string(tmp.path().join("agents.json")).unwrap(), "{not json");
    }

    #[test]
    fn invalid_agents_are_refused() {
        let tmp = tempfile::tempdir().unwrap();
        assert!(Store::new(tmp.path()).upsert(agent("a", " ")).is_err());
    }
}
