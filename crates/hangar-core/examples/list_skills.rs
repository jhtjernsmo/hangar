//! Prints the skill library Hangar would show on this PC: `cargo run -p hangar-core --example list_skills`.

fn main() {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).expect("no home folder");
    let lib = hangar_core::skills::library(Some(&std::path::Path::new(&home).join(".claude")));
    let count = |s| lib.iter().filter(|k| k.source == s).count();
    use hangar_core::skills::Source::*;
    println!("{} skills: {} starter, {} yours, {} from plugins", lib.len(), count(Starter), count(Yours), count(Plugin));
    for s in lib.iter().filter(|s| s.description.is_empty()) {
        println!("no description: {}", s.id);
    }
    for s in lib.iter().filter(|s| s.source != Starter).take(8) {
        println!("{:<40} {}", s.id, s.description.chars().take(70).collect::<String>());
    }
}
