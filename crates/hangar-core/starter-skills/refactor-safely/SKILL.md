---
name: refactor-safely
description: Change structure without changing behaviour, in steps that keep the tests green. Use when renaming, moving or splitting code.
---

1. Make sure tests cover the behaviour you are about to move. Add them first if not.
2. Change one thing at a time: rename, then move, then split.
3. Run the tests after each step.
4. Never mix a refactor with a behaviour change in the same step.
