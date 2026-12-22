---
name: windows-friendly
description: Handle Windows paths, line endings and shells correctly. Use when code or scripts must run on Windows.
---

- Build paths with the platform's path tools, never by joining strings with "/".
- Expect backslashes, drive letters, spaces and long paths.
- Do not assume bash; check whether a script runs in PowerShell.
- Keep line endings as the repository has them (check .gitattributes).
