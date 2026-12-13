---
'@namzu/desktop': patch
---

The app's internal id is now `ai.namzu.desktop` (installer and Windows notification identity). The installer keeps the install key it always used, so an installed copy upgrades in place: same uninstall entry, same folder, same shortcuts, and your conversations and settings stay where they were. The install smoke now checks this by installing the published 0.8.100 installer and running the new one over it.
