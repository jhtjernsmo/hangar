//! The skill library: Hangar's starter skills plus the Claude Code skills on this PC.
//!
//! A skill's id is the name Claude Code's Skill tool uses for it, so the rule checker
//! can compare them directly: `hangar:<name>` for starter skills (they load as the
//! "hangar" plugin), `<name>` for the person's own skills, `<plugin>:<name>` for skills
//! that come with an installed plugin.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::Serialize;

use crate::starter::STARTER;

/// Name of the plugin that starter skills are loaded as.
pub const STARTER_PLUGIN: &str = "hangar";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    /// Ships with Hangar.
    Starter,
    /// In the person's own Claude Code skills folder.
    Yours,
    /// Comes with an installed Claude Code plugin.
    Plugin,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Skill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub source: Source,
    /// The plugin a plugin skill comes from.
    pub plugin: Option<String>,
    /// Where SKILL.md is, for installed skills.
    pub path: Option<String>,
}

/// Every skill Hangar can switch on, sorted by category then name.
/// `claude_dir` is the person's `.claude` folder; a missing one just means no installed skills.
pub fn library(claude_dir: Option<&Path>) -> Vec<Skill> {
    let mut out: Vec<Skill> = STARTER
        .iter()
        .map(|(name, category, text)| {
            let (_, description) = front_matter(text);
            Skill {
                id: format!("{STARTER_PLUGIN}:{name}"),
                name: (*name).to_string(),
                description,
                category: (*category).to_string(),
                source: Source::Starter,
                plugin: None,
                path: None,
            }
        })
        .collect();
    if let Some(dir) = claude_dir {
        out.extend(own_skills(&dir.join("skills")));
        out.extend(plugin_skills(&dir.join("plugins").join("cache")));
    }
    out.sort_by(|a, b| (rank(a.source), &a.category, &a.name).cmp(&(rank(b.source), &b.category, &b.name)));
    out
}

fn rank(s: Source) -> u8 {
    match s {
        Source::Starter => 0,
        Source::Yours => 1,
        Source::Plugin => 2,
    }
}

/// The full SKILL.md of a skill, to show in the library.
pub fn read(skill: &Skill) -> Result<String, String> {
    if skill.source == Source::Starter {
        return STARTER.iter().find(|(n, _, _)| *n == skill.name).map(|(_, _, t)| (*t).to_string()).ok_or_else(|| "Skill not found.".to_string());
    }
    let path = skill.path.as_deref().ok_or("This skill has no file.")?;
    fs::read_to_string(path).map_err(|e| format!("Could not read {path}: {e}"))
}

fn own_skills(dir: &Path) -> Vec<Skill> {
    let mut out = Vec::new();
    for (folder, file) in skill_files(dir) {
        if let Some(s) = parse_file(&folder, &file, Source::Yours, None) {
            out.push(s);
        }
    }
    out
}

/// Plugin skills live at `cache/<marketplace>/<plugin>/<version>/skills/<skill>/SKILL.md`.
/// Several versions of a plugin may be cached; the newest one wins.
fn plugin_skills(cache: &Path) -> Vec<Skill> {
    let mut newest: BTreeMap<String, (SystemTime, PathBuf)> = BTreeMap::new();
    for market in subdirs(cache) {
        for plugin in subdirs(&market) {
            let name = file_name(&plugin);
            for version in subdirs(&plugin) {
                if !version.join("skills").is_dir() {
                    continue;
                }
                let t = fs::metadata(&version).and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
                if newest.get(&name).is_none_or(|(old, _)| t > *old) {
                    newest.insert(name.clone(), (t, version));
                }
            }
        }
    }
    let mut out = Vec::new();
    for (plugin, (_, version)) in newest {
        for (folder, file) in skill_files(&version.join("skills")) {
            if let Some(s) = parse_file(&folder, &file, Source::Plugin, Some(&plugin)) {
                out.push(s);
            }
        }
    }
    out
}

fn skill_files(dir: &Path) -> Vec<(PathBuf, PathBuf)> {
    subdirs(dir).into_iter().map(|d| (d.clone(), d.join("SKILL.md"))).filter(|(_, f)| f.is_file()).collect()
}

fn parse_file(folder: &Path, file: &Path, source: Source, plugin: Option<&str>) -> Option<Skill> {
    let text = fs::read_to_string(file).ok()?;
    let (name, description) = front_matter(&text);
    let name = name.unwrap_or_else(|| file_name(folder));
    let id = match plugin {
        Some(p) => format!("{p}:{name}"),
        None => name.clone(),
    };
    let category = match plugin {
        Some(p) => p.to_string(),
        None => "Your skills".to_string(),
    };
    Some(Skill { id, name, description, category, source, plugin: plugin.map(str::to_string), path: Some(file.to_string_lossy().into_owned()) })
}

fn subdirs(dir: &Path) -> Vec<PathBuf> {
    let Ok(rd) = fs::read_dir(dir) else { return Vec::new() };
    let mut v: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect();
    v.sort();
    v
}

fn file_name(p: &Path) -> String {
    p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

/// Reads `name` and `description` from a SKILL.md front matter block.
/// Handles plain, quoted and folded (`>` or `|`) values.
pub fn front_matter(text: &str) -> (Option<String>, String) {
    let text = text.trim_start_matches('\u{feff}');
    let mut lines = text.lines();
    if lines.next().map(str::trim) != Some("---") {
        return (None, String::new());
    }
    let block: Vec<&str> = lines.take_while(|l| l.trim() != "---").collect();
    let value = |key: &str| -> Option<String> {
        let i = block.iter().position(|l| l.starts_with(&format!("{key}:")))?;
        let first = block[i][key.len() + 1..].trim();
        let raw = if first.is_empty() || first == ">" || first == "|" || first == ">-" || first == "|-" {
            block[i + 1..]
                .iter()
                .take_while(|l| l.starts_with(' ') || l.starts_with('\t') || l.trim().is_empty())
                .map(|l| l.trim())
                .collect::<Vec<_>>()
                .join(" ")
        } else {
            first.to_string()
        };
        let raw = raw.trim();
        let unq = raw.strip_prefix('"').and_then(|r| r.strip_suffix('"')).or_else(|| raw.strip_prefix('\'').and_then(|r| r.strip_suffix('\''))).unwrap_or(raw);
        Some(unq.trim().to_string())
    };
    (value("name").filter(|n| !n.is_empty()), value("description").unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starter_skills_all_have_a_description() {
        let lib = library(None);
        assert_eq!(lib.len(), STARTER.len());
        assert!(lib.len() >= 20);
        for s in &lib {
            assert!(s.id.starts_with("hangar:"), "{}", s.id);
            assert!(s.description.len() > 30, "{} has a thin description", s.name);
        }
    }

    #[test]
    fn front_matter_reads_plain_quoted_and_folded_values() {
        assert_eq!(front_matter("---\nname: a\ndescription: Does a.\n---\nbody"), (Some("a".into()), "Does a.".into()));
        assert_eq!(front_matter("---\nname: \"b\"\ndescription: 'Quoted.'\n---"), (Some("b".into()), "Quoted.".into()));
        assert_eq!(front_matter("---\nname: c\ndescription: >\n  Line one\n  line two.\nother: x\n---"), (Some("c".into()), "Line one line two.".into()));
        assert_eq!(front_matter("no front matter"), (None, String::new()));
    }

    #[test]
    fn finds_own_and_plugin_skills_and_keeps_the_newest_plugin_version() {
        let tmp = tempfile::tempdir().unwrap();
        let claude = tmp.path();
        let write = |p: PathBuf, body: &str| {
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(p, body).unwrap();
        };
        write(claude.join("skills/mine/SKILL.md"), "---\nname: mine\ndescription: My own skill.\n---\n");
        write(claude.join("plugins/cache/market/tools/1.0.0/skills/old/SKILL.md"), "---\nname: old\ndescription: Old one.\n---\n");
        std::thread::sleep(std::time::Duration::from_millis(30));
        write(claude.join("plugins/cache/market/tools/2.0.0/skills/fresh/SKILL.md"), "---\nname: fresh\ndescription: New one.\n---\n");
        let lib = library(Some(claude));
        let ids: Vec<&str> = lib.iter().map(|s| s.id.as_str()).collect();
        assert!(ids.contains(&"mine"));
        assert!(ids.contains(&"tools:fresh"));
        assert!(!ids.contains(&"tools:old"));
        let mine = lib.iter().find(|s| s.id == "mine").unwrap();
        assert_eq!(read(mine).unwrap(), "---\nname: mine\ndescription: My own skill.\n---\n");
    }
}
