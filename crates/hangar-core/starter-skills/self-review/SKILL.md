---
name: self-review
description: Read your own diff for bugs before finishing. Use after making code changes and before reporting back.
---

Go through the full diff once more and check:
- Off-by-one errors, null or empty input, error paths that are swallowed.
- Leftover debug output, commented-out code and TODOs you added.
- Names that no longer match what the code does.
- Tests that pass for the wrong reason.
Fix what you find, then report.
