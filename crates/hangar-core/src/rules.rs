//! An agent's rules, and the checker that applies them to one tool call.
//!
//! Hangar starts Claude Code with a PreToolUse hook. Before every tool call the hook
//! sends the call here; [`decide`] says whether it may go ahead, needs the person's OK,
//! or is blocked. When a call touches several rules, the strictest one wins.

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Decision {
    Allow,
    Ask,
    Block,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RuleKind {
    OwnFolder,
    OutsideFolder,
    Secrets,
    Install,
    Commands,
    Internet,
    Push,
}

impl RuleKind {
    /// The rule's name as the person sees it in the app.
    pub fn label(self) -> &'static str {
        match self {
            RuleKind::OwnFolder => "Change files in its folder",
            RuleKind::OutsideFolder => "Change files outside its folder",
            RuleKind::Secrets => "Open .env and other secret files",
            RuleKind::Install => "Install packages",
            RuleKind::Commands => "Run other commands",
            RuleKind::Internet => "Use the internet",
            RuleKind::Push => "Push to Git",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rules {
    pub own_folder: Decision,
    pub outside_folder: Decision,
    pub secrets: Decision,
    pub install: Decision,
    pub commands: Decision,
    pub internet: Decision,
    pub push: Decision,
}

impl Default for Rules {
    /// A careful start: work freely in the folder, ask for installs, commands and the
    /// internet, never touch secrets, other folders or the remote.
    fn default() -> Self {
        Rules {
            own_folder: Decision::Allow,
            outside_folder: Decision::Block,
            secrets: Decision::Block,
            install: Decision::Ask,
            commands: Decision::Ask,
            internet: Decision::Ask,
            push: Decision::Block,
        }
    }
}

impl Rules {
    pub fn get(&self, kind: RuleKind) -> Decision {
        match kind {
            RuleKind::OwnFolder => self.own_folder,
            RuleKind::OutsideFolder => self.outside_folder,
            RuleKind::Secrets => self.secrets,
            RuleKind::Install => self.install,
            RuleKind::Commands => self.commands,
            RuleKind::Internet => self.internet,
            RuleKind::Push => self.push,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Verdict {
    pub decision: Decision,
    /// Why, in words for the person ("Install packages is set to Ask.").
    pub reason: String,
    pub rule: Option<RuleKind>,
}

impl Verdict {
    fn allow() -> Self {
        Verdict { decision: Decision::Allow, reason: String::new(), rule: None }
    }
}

/// What the checker needs to know about the agent making the call.
pub struct Context<'a> {
    pub rules: &'a Rules,
    pub folder: &'a str,
    /// Skill names switched on for this agent. Any other skill is blocked.
    pub skills: &'a [String],
}

/// Decides one tool call. `tool_input` is the hook's `tool_input` object.
pub fn decide(ctx: &Context, tool_name: &str, tool_input: &Value) -> Verdict {
    let s = |k: &str| tool_input.get(k).and_then(Value::as_str).unwrap_or("");
    let mut kinds: Vec<RuleKind> = Vec::new();
    match tool_name {
        "Edit" | "Write" | "MultiEdit" | "NotebookEdit" => {
            let path = if tool_name == "NotebookEdit" { s("notebook_path") } else { s("file_path") };
            kinds.push(if is_secret_path(path) {
                RuleKind::Secrets
            } else if is_inside(ctx.folder, path) {
                RuleKind::OwnFolder
            } else {
                RuleKind::OutsideFolder
            });
        }
        // Reading is free, except secret files.
        "Read" | "Grep" | "Glob" => {
            let path = if tool_name == "Read" { s("file_path") } else { s("path") };
            if is_secret_path(path) || is_secret_path(s("pattern")) || is_secret_path(s("glob")) {
                kinds.push(RuleKind::Secrets);
            }
        }
        "Bash" | "PowerShell" => kinds = classify_command(s("command")),
        "WebFetch" | "WebSearch" => kinds.push(RuleKind::Internet),
        "Skill" => {
            let name = s("skill").trim_start_matches('/');
            // Claude Code names plugin skills "plugin:skill" but may use the short name when it is unique.
            let on = ctx.skills.iter().any(|k| k == name || (!name.contains(':') && k.rsplit(':').next() == Some(name)));
            return if on {
                Verdict::allow()
            } else {
                Verdict { decision: Decision::Block, reason: format!("The skill {name} is not switched on for this agent."), rule: None }
            };
        }
        _ => {}
    }
    strictest(ctx.rules, &kinds)
}

fn strictest(rules: &Rules, kinds: &[RuleKind]) -> Verdict {
    let Some(&kind) = kinds.iter().max_by_key(|k| rules.get(**k)) else { return Verdict::allow() };
    let decision = rules.get(kind);
    let word = match decision {
        Decision::Allow => return Verdict::allow(),
        Decision::Ask => "Ask",
        Decision::Block => "Block",
    };
    Verdict { decision, reason: format!("{} is set to {word}.", kind.label()), rule: Some(kind) }
}

/// Sorts a shell command into the rules it touches. Unknown commands count as "other commands".
pub fn classify_command(command: &str) -> Vec<RuleKind> {
    let c = format!(" {} ", command.to_lowercase().replace(['\n', '\t', ';', '&', '|', '(', ')'], " "));
    let has = |needles: &[&str]| needles.iter().any(|n| c.contains(n));
    let mut kinds = vec![RuleKind::Commands];
    if has(&[" git push"]) {
        kinds.push(RuleKind::Push);
    }
    if has(&[
        " npm install",
        " npm i ",
        " npm add",
        " npm ci",
        " pnpm add",
        " pnpm install",
        " pnpm i ",
        " yarn add",
        " yarn install",
        " bun add",
        " bun install",
        " pip install",
        " pip3 install",
        " uv add",
        " uv pip install",
        " cargo add",
        " cargo install",
        " winget install",
        " choco install",
        " scoop install",
        " dotnet add package",
        " go get",
        " go install",
        " install-module",
        " npx ",
        " pnpx ",
        " bunx ",
    ]) {
        kinds.push(RuleKind::Install);
    }
    if has(&[
        " curl ",
        " curl.exe",
        " wget ",
        " invoke-webrequest",
        " iwr ",
        " invoke-restmethod",
        " irm ",
        " git clone",
        " git fetch",
        " git pull",
        " ssh ",
        " scp ",
    ]) {
        kinds.push(RuleKind::Internet);
    }
    if c.split(|ch: char| ch.is_whitespace() || ch == '"' || ch == '\'' || ch == '>' || ch == '<').any(is_secret_path) {
        kinds.push(RuleKind::Secrets);
    }
    kinds
}

/// Files that usually hold keys or passwords.
pub fn is_secret_path(path: &str) -> bool {
    if path.is_empty() {
        return false;
    }
    let p = path.to_lowercase().replace('/', "\\");
    let name = p.rsplit('\\').next().unwrap_or(&p);
    let example = name.ends_with(".example") || name.ends_with(".sample") || name.ends_with(".template");
    if (name == ".env" || name.starts_with(".env.")) && !example {
        return true;
    }
    let ext_secret = [".pem", ".key", ".pfx", ".p12", ".kdbx"].iter().any(|e| name.ends_with(e));
    let name_secret = name.starts_with("id_rsa") || name.starts_with("id_ed25519") || name.starts_with("credentials") || name == ".npmrc" || name == ".pypirc";
    let dir_secret = ["\\.ssh\\", "\\.aws\\", "\\.azure\\", "\\.gnupg\\"].iter().any(|d| p.contains(d));
    ext_secret || name_secret || dir_secret
}

/// Whether `path` is the folder or inside it. Relative paths count as inside.
pub fn is_inside(folder: &str, path: &str) -> bool {
    let norm = |s: &str| {
        let mut s = s.trim().to_lowercase().replace('/', "\\");
        while s.ends_with('\\') {
            s.pop();
        }
        s
    };
    let (f, p) = (norm(folder), norm(path));
    if p.is_empty() {
        return true;
    }
    let absolute = p.starts_with("\\\\") || p.as_bytes().get(1) == Some(&b':') || p.starts_with('\\');
    if !absolute {
        return !p.split('\\').any(|part| part == "..");
    }
    if p.split('\\').any(|part| part == "..") {
        return false;
    }
    p == f || p.starts_with(&format!("{f}\\"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const FOLDER: &str = r"C:\Users\me\repos\shop";

    fn check(rules: &Rules, tool: &str, input: Value) -> Verdict {
        let skills = vec!["hangar:test-first".to_string(), "design-md-library".to_string()];
        decide(&Context { rules, folder: FOLDER, skills: &skills }, tool, &input)
    }

    #[test]
    fn edits_inside_the_folder_follow_the_own_folder_rule() {
        let r = Rules::default();
        assert_eq!(check(&r, "Edit", json!({"file_path": r"C:\Users\me\repos\shop\src\a.ts"})).decision, Decision::Allow);
        assert_eq!(check(&r, "Write", json!({"file_path": "c:/users/me/repos/shop/b.ts"})).decision, Decision::Allow);
    }

    #[test]
    fn edits_outside_the_folder_are_blocked_by_default() {
        let v = check(&Rules::default(), "Write", json!({"file_path": r"C:\Users\me\repos\other\a.ts"}));
        assert_eq!(v.decision, Decision::Block);
        assert_eq!(v.rule, Some(RuleKind::OutsideFolder));
        assert_eq!(v.reason, "Change files outside its folder is set to Block.");
    }

    #[test]
    fn a_sibling_folder_with_the_same_prefix_is_outside() {
        assert!(!is_inside(FOLDER, r"C:\Users\me\repos\shop-old\a.ts"));
        assert!(!is_inside(FOLDER, r"C:\Users\me\repos\shop\..\other\a.ts"));
        assert!(is_inside(FOLDER, r"src\a.ts"));
        assert!(!is_inside(FOLDER, r"..\other\a.ts"));
    }

    #[test]
    fn secret_files_are_caught_for_reads_writes_and_commands() {
        let r = Rules::default();
        assert_eq!(check(&r, "Read", json!({"file_path": r"C:\Users\me\repos\shop\.env"})).rule, Some(RuleKind::Secrets));
        assert_eq!(check(&r, "Edit", json!({"file_path": r"C:\Users\me\repos\shop\.env.local"})).decision, Decision::Block);
        assert_eq!(check(&r, "Bash", json!({"command": "cat .env"})).rule, Some(RuleKind::Secrets));
        assert_eq!(check(&r, "Read", json!({"file_path": r"C:\Users\me\repos\shop\.env.example"})).decision, Decision::Allow);
        assert!(is_secret_path(r"C:\Users\me\.ssh\config"));
    }

    #[test]
    fn commands_are_sorted_into_rules() {
        assert!(classify_command("npm install lru-cache").contains(&RuleKind::Install));
        assert!(classify_command("cd app && git push origin main").contains(&RuleKind::Push));
        assert!(classify_command("curl https://example.com").contains(&RuleKind::Internet));
        assert_eq!(classify_command("npm test"), vec![RuleKind::Commands]);
    }

    #[test]
    fn the_strictest_rule_wins() {
        let r = Rules { commands: Decision::Allow, install: Decision::Ask, internet: Decision::Allow, ..Rules::default() };
        let v = check(&r, "Bash", json!({"command": "npm install left-pad"}));
        assert_eq!(v.decision, Decision::Ask);
        assert_eq!(v.reason, "Install packages is set to Ask.");
        let v = check(&r, "Bash", json!({"command": "npm install x && git push"}));
        assert_eq!(v.decision, Decision::Block);
    }

    #[test]
    fn only_switched_on_skills_may_run() {
        let r = Rules::default();
        assert_eq!(check(&r, "Skill", json!({"skill": "test-first"})).decision, Decision::Allow);
        assert_eq!(check(&r, "Skill", json!({"skill": "hangar:test-first"})).decision, Decision::Allow);
        assert_eq!(check(&r, "Skill", json!({"skill": "design-md-library"})).decision, Decision::Allow);
        assert_eq!(check(&r, "Skill", json!({"skill": "img2threejs"})).decision, Decision::Block);
        // A short name must not unlock a different plugin's skill of the same name.
        assert_eq!(check(&r, "Skill", json!({"skill": "ecc:test-first"})).decision, Decision::Block);
    }

    #[test]
    fn unknown_tools_are_allowed() {
        assert_eq!(check(&Rules::default(), "TodoWrite", json!({})).decision, Decision::Allow);
    }
}
