---
plugins: ["../../plugins/starterkit"]
max_turns: 25
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Agent]
---

/starterkit:verify I have finished the uncommitted change in this repository (it is my own code, you can run its tests). Is it really done? Only report.
