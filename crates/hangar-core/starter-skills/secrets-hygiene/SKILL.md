---
name: secrets-hygiene
description: Never print, log, copy or commit secrets. Use whenever code touches keys, tokens, passwords or .env files.
---

- Do not open .env or key files unless the task needs it, and never echo their values.
- Read secrets from environment variables or the system keyring in code.
- Never put real values in tests, examples, logs or commit messages. Use obvious placeholders.
- If you find a committed secret, stop and tell the person; do not try to rewrite history yourself.
