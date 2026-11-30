---
description: Investigate a defect in this bot and patch only this repository.
---

# Fix a bug in incident-rca

1. Read the report. Use `search_repo` and `read_repo_file` on this checkout. Do not call `load_fixture_evidence`.
2. Trace why the behavior happens. Do not stop at the line that shows the symptom.
3. If a screenshot has no readable text and the report is still unclear, do not guess.
4. Change only the files required. Match the surrounding code.
5. Call `open_fix_pr` with the incident id, a one-sentence summary, and the full new contents of each changed file.
6. If the cause is outside this repo, needs a redesign, or is not reproducible, call `open_fix_pr` with `noFix: true` and a reason. Do not invent a patch.
7. Record the finding with `update_incident`. Do not resolve the incident and do not write an RCA.
8. Never put a pull request URL in the Slack reply.
