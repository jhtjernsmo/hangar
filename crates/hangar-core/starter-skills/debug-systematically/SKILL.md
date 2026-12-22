---
name: debug-systematically
description: Reproduce, narrow down, fix and verify instead of guessing. Use when something fails and the cause is not obvious.
---

1. Reproduce the problem and write down the exact steps and output.
2. Narrow it down: smallest input, last working version, first failing line.
3. Form one hypothesis at a time and test it with evidence (logs, a test, a debugger).
4. Fix the cause, not the symptom.
5. Verify with the original reproduction and add a test that would have caught it.
