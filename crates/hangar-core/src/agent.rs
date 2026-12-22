//! An agent is Claude Code with a chosen model, a folder, rules, skills and instructions.

use serde::{Deserialize, Serialize};

use crate::rules::Rules;

/// Where the model runs. Claude models go through the person's normal Claude Code sign-in; a local
/// model is any server on this PC (or network) that speaks the Anthropic Messages API, such as
/// Ollama or LM Studio.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "kind")]
pub enum Provider {
    #[default]
    Claude,
    Local {
        /// For example `http://localhost:11434` (Ollama) or `http://localhost:1234` (LM Studio).
        base_url: String,
    },
}

/// Earlier versions stored one of four short names; they become the matching model id.
fn legacy_model(id: &str) -> Option<&'static str> {
    Some(match id {
        "fable" => "claude-fable-5-2",
        "opus" => "claude-opus-5-6",
        "sonnet" => "claude-sonnet-5-6",
        "haiku" => "claude-haiku-5-5",
        _ => return None,
    })
}

fn model_id<'de, D: serde::Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    let id = String::deserialize(d)?;
    Ok(legacy_model(&id).map(str::to_owned).unwrap_or(id))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Effort {
    Low,
    Medium,
    High,
}

impl Effort {
    pub fn as_str(self) -> &'static str {
        match self {
            Effort::Low => "low",
            Effort::Medium => "medium",
            Effort::High => "high",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Agent {
    pub id: String,
    pub name: String,
    /// Any model id `claude --model` accepts: a Claude model, an alias, or a local model's name.
    #[serde(deserialize_with = "model_id")]
    pub model: String,
    #[serde(default)]
    pub provider: Provider,
    pub effort: Effort,
    /// The folder the agent works in. Its "own folder" rule covers everything inside it.
    pub folder: String,
    pub rules: Rules,
    /// Skill ids that are switched on for this agent.
    #[serde(default)]
    pub skills: Vec<String>,
    #[serde(default)]
    pub instructions: String,
}

impl Agent {
    /// Checks what the UI can't be trusted to check. Returns a message for the person.
    pub fn validate(&self) -> Result<(), String> {
        if self.name.trim().is_empty() {
            return Err("Give the agent a name.".into());
        }
        if self.name.chars().count() > 60 {
            return Err("Keep the name under 60 characters.".into());
        }
        let model = self.model.trim();
        if model.is_empty() {
            return Err("Choose a model.".into());
        }
        if model.len() > 200 || model.chars().any(|c| c.is_whitespace() || c.is_control() || c == '"') {
            return Err("A model name has no spaces or quotes. Copy it exactly as your model server lists it.".into());
        }
        if let Provider::Local { base_url } = &self.provider {
            let u = base_url.trim();
            if !(u.starts_with("http://") || u.starts_with("https://")) || u.len() < 10 || u.chars().any(char::is_whitespace) {
                return Err("The local server address should look like http://localhost:11434.".into());
            }
        }
        if self.folder.trim().is_empty() {
            return Err("Choose the folder the agent works in.".into());
        }
        if self.instructions.len() > 20_000 {
            return Err("The instructions are too long. Keep them under 20,000 characters.".into());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn agent() -> Agent {
        Agent {
            id: "a1".into(),
            name: "Alert fixer".into(),
            model: "claude-opus-5-6".into(),
            provider: Provider::Claude,
            effort: Effort::Medium,
            folder: r"C:\repos\shop".into(),
            rules: Rules::default(),
            skills: vec![],
            instructions: String::new(),
        }
    }

    #[test]
    fn old_short_model_names_become_model_ids() {
        let mut v = serde_json::to_value(agent()).unwrap();
        v["model"] = "haiku".into();
        v.as_object_mut().unwrap().remove("provider");
        let back: Agent = serde_json::from_value(v).unwrap();
        assert_eq!(back.model, "claude-haiku-5-5");
        assert_eq!(back.provider, Provider::Claude);
    }

    #[test]
    fn any_model_and_local_servers_are_accepted() {
        let local = Agent { model: "qwen3.5:32b".into(), provider: Provider::Local { base_url: "http://localhost:11434".into() }, ..agent() };
        assert!(local.validate().is_ok());
        let json = serde_json::to_string(&local).unwrap();
        assert!(json.contains(r#""provider":{"kind":"local","baseUrl":"http://localhost:11434"}"#), "{json}");
        assert!(Agent { model: "".into(), ..agent() }.validate().is_err());
        assert!(Agent { model: "two words".into(), ..agent() }.validate().is_err());
        assert!(Agent { provider: Provider::Local { base_url: "localhost".into() }, ..local }.validate().is_err());
    }

    #[test]
    fn validate_wants_a_name_and_folder() {
        assert!(agent().validate().is_ok());
        assert!(Agent { name: "  ".into(), ..agent() }.validate().is_err());
        assert!(Agent { folder: "".into(), ..agent() }.validate().is_err());
    }

    #[test]
    fn json_round_trip() {
        let json = serde_json::to_string(&agent()).unwrap();
        assert!(json.contains(r#""model":"claude-opus-5-6""#));
        let back: Agent = serde_json::from_str(&json).unwrap();
        assert_eq!(back, agent());
    }
}
