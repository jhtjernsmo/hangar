//! Local model servers (Ollama, LM Studio and others that speak the Anthropic Messages API).

use serde_json::Value;

/// Well-known servers, offered as one-click choices in the UI.
pub const PRESETS: &[(&str, &str)] = &[("Ollama", "http://localhost:11434"), ("LM Studio", "http://localhost:1234")];

/// The addresses to try, in order, to list the installed models of a server at `base_url`.
pub fn list_urls(base_url: &str) -> [String; 2] {
    let b = base_url.trim().trim_end_matches('/');
    [format!("{b}/api/tags"), format!("{b}/v1/models")]
}

/// Model names from Ollama's `/api/tags` (`models[].name`) or an OpenAI-style `/v1/models` (`data[].id`).
pub fn parse_model_list(body: &str) -> Option<Vec<String>> {
    let v: Value = serde_json::from_str(body).ok()?;
    let (list, key) = if let Some(m) = v.get("models").and_then(Value::as_array) { (m, "name") } else { (v.get("data")?.as_array()?, "id") };
    let mut names: Vec<String> = list.iter().filter_map(|m| m.get(key).and_then(Value::as_str)).map(str::to_owned).collect();
    names.sort();
    names.dedup();
    Some(names)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_ollama_and_openai_style_lists() {
        let ollama = r#"{"models":[{"name":"qwen3.5:32b","details":{}},{"name":"gemma4","details":{}}]}"#;
        assert_eq!(parse_model_list(ollama).unwrap(), ["gemma4", "qwen3.5:32b"]);
        let lms = r#"{"object":"list","data":[{"id":"openai/gpt-oss-20b","object":"model"}]}"#;
        assert_eq!(parse_model_list(lms).unwrap(), ["openai/gpt-oss-20b"]);
        assert!(parse_model_list("<html>").is_none());
    }

    #[test]
    fn list_urls_ignore_a_trailing_slash() {
        assert_eq!(list_urls("http://localhost:11434/")[0], "http://localhost:11434/api/tags");
    }
}
