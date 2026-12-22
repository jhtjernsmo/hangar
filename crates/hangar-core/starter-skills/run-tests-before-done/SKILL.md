---
name: run-tests-before-done
description: Run the project's tests, type check and linter before saying a task is done. Use at the end of any task that changed code.
---

1. Find how this project runs checks: package.json scripts, Makefile, Cargo, CI workflow files.
2. Run tests, type check and lint. Fix what your change broke.
3. If something was already failing before your change, say so instead of hiding it.
4. Report the commands you ran and their results in one short list.
