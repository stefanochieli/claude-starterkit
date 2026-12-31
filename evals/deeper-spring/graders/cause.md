---
type: llm
---

PASS if the reply says, from the project's code, that the stock is read, checked and saved without a lock or version check (a race between concurrent checkouts, lost update).
FAIL if it only talks about overselling in general, or does not name this cause.
