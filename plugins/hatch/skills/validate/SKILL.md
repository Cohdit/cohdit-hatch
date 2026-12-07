---
name: validate
description: Before anything is drawn or built, put a landing page for the agreed idea in front of real people and count who signs up; building waits for 20 sign-ups in a week. Triggers on "make my landing page", "validate it", "test the idea", "put it live" while a landing page is open, "change the page", "how's my page doing", "how many signed up", "build it anyway", "drop this idea", and straight after an idea is agreed.
---

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/hatch.js" content skill validate`.
If it prints an error line, show that line to the person word for word and stop.
Otherwise follow the printed instructions exactly as if they were this file.
