# Fixtures of the intake tests

The made-up answers and expected lines that `monitor/test/intake.test.mjs` reads (priitkustala/ai-news#232,
priitkustala/ai-news#313). Every id is a plain word (`issue-node-21`, `project-ops`); no title, body or id here is
real.

| File | What it holds | Read by |
|---|---|---|
| `boards.json` | the BOARDS answer: Engineering board, Operations board with the lane Triage, Product Discovery with the lane Inbox | every test |
| `boards-without-operations.json` | the BOARDS answer without the Operations board | I5 |
| `boards-without-triage.json` | the BOARDS answer whose Operations board has no lane Triage | I5 |
| `issues-ai-news.json` | the ISSUES answer of priitkustala/ai-news: a Bug-form report on no board, one on a board | I1, I4, I6, I8, I9, I10 |
| `issues-ai-news-frontend.json` | the ISSUES answer of priitkustala/ai-news-frontend: two alert reports (one on a board) and a Feature-form report | I1, I4, I6, I8, I9, I10 |
| `issues-ai-news-applied.json`, `issues-ai-news-frontend-applied.json` | the same reports with the adds of I1 applied | I2 |
| `issues-source-request.json` | a Source request report with no Precondition heading | I3 |
| `issues-without-number.json` | an issue record without its number | I7 |
| `issues-none.json` | an empty ISSUES answer, the default answer of priitkustala/ai-news-backend | I3 and every test that names no backend answer |
| `issues-ai-news-backend.json` (#313) | the ISSUES answer of priitkustala/ai-news-backend: a needs-triage Feature-form report on no board, a needs-triage Bug-form report (a line `### Precondition`) on no board, a needs-triage report on a board | I10 |
| `issues-triaged.json` (#313) | two reports labelled triaged and not needs-triage on no board: a Bug-form report, a Feature-form report | I12 |
| `issues-triaged-on-board.json` (#313) | a report labelled triaged on a board and one on no board | I13 |
| `expected-calls-i1.txt` | the gh calls of I1, one per line: the board read, the three issue reads, then the add and lane of each report | I1, I2, I4, I6 |
| `expected-output-i10.txt` (#313) | the whole output of the dry run of I10 | I10 |
| `expected-output-i12.txt` (#313) | the whole output of the dry run of I12 | I12 |
| `expected-output-i13.txt` (#313) | the whole output of the dry run of I13 | I13 |
