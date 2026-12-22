---
name: rust-idioms
description: Write idiomatic Rust that passes clippy, without unwrap in library code. Use in Rust projects.
---

- Return Result with useful errors; reserve unwrap and expect for tests and true invariants, with a reason.
- Run cargo fmt and cargo clippy, and fix the warnings you caused.
- Prefer borrowing over cloning; clone when it makes the code clearer.
- Keep unsafe out unless the task needs it, and comment why.
