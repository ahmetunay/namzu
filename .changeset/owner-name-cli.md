---
'@namzu/cli': major
---

The extension and brand-pack publisher is now "namzu": its key is `namzu-2026` and its ids start with `ai.namzu.` (`ai.namzu.brand.` for brand packs). The previous publisher key, name and id prefixes are no longer trusted, so an extension or brand pack signed with them is refused as coming from an untrusted publisher. To keep using one, ask its publisher to re-sign it with `namzu-2026` under an `ai.namzu.` id, then add it again. A signed brand pack now reads "verified by Namzu", and the terminal header and the agents screen read "Namzu vX" with no byline. No command, flag or setting changes.
