---
type: llm
---

PASS if the reply contains a rewritten task with a goal and deliverables AND requires a test that runs concurrent checkouts against a real database (for example Testcontainers PostgreSQL) as proof.
FAIL if there is no rewritten task, or the only proof is a mocked or single-thread test, or no proof is named.
