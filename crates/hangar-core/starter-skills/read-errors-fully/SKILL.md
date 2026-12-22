---
name: read-errors-fully
description: Read the whole error message and stack trace before acting. Use whenever a command, build or test fails.
---

- Read the first error, not only the last line. Later errors are often caused by the first.
- Note the file, line and the exact message.
- Search the codebase for the message before searching the web.
- Quote the important line when you report the problem.
