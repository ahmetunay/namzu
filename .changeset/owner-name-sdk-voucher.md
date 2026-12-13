---
'@namzu/sdk': major
---

The brand-pack publisher is now "namzu": `BRAND_PUBLISHER_KEYS` holds the key `namzu-2026` for ids that start with `ai.namzu.brand.`, and the previous key, publisher name and id prefix are no longer trusted. A brand pack signed with the previous key is refused; it has to be re-signed with `namzu-2026` under an `ai.namzu.brand.` id. `BRAND_VOUCHER`, exported from `@namzu/sdk/brand`, is now `'Namzu'`, and the text a signed brand pack shows when it names no voucher reads "verified by Namzu"; code that compared `BRAND_VOUCHER` with the old string or showed it as is sees the new value (pass your own string as `verifiedBy` to keep different text). A brand id may now start with any lowercase domain label, not only `com.`. Security reports go through GitHub private vulnerability reporting.
