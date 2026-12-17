# STRYT Archive & Reference Directory

Non-runtime documentation, launch assets, media, scratch scripts, and generated reports organized out of the repository root.

## Folders

| Folder | Tracked in Git? | Purpose |
|---|---|---|
| [`docs/`](./docs/README.md) | Yes | Project docs: `product/` (`PRODUCT_SCREEN_ATLAS.md`), `engineering/` (`ARCHITECTURE.md`, `TEAM_ACCESS_ARCHITECTURE_AND_FLOW.md`), `database/` (`DATABASE_STRUCTURE.md`), `launch/` (`PLAY_CLOSED_TEST_TODAY.md`, tracker xlsx, remediation status), `plans/`, `audits/`, `design/`, `gaps/`, `marketing/`, `security/`, `qa/`, `trackers/` |
| `brand/` | Yes | Approved brand masters (app icon, lockup, wordmark; 2000×2000 PNGs). `npm run brand:assets` builds every app icon, splash, web icon and the Play listing icon from them |
| [`playstore-assets/`](./playstore-assets/README_UPLOAD_GUIDE.md) | Yes | Store listing metadata, Play Console declarations, graphics, and screenshots |
| [`Agent/`](./Agent/README.md) | Yes | Historical agent rules, workflows, and templates |
| `scratch/` | Mostly ignored (`.env*` ignored) | One-off scratch SQL/scripts and `.env` backups |
| `media/` | **No** (`.gitignore`) | Local launch videos and social graphics (`delivery-verification-video/`, `instagram_posts/`) |
| `output/` | **No** (`.gitignore`) | Generated reports (`reports/`), JVM crash/replay logs (`logs/`), and review exports |
| `skills/` | **No** (`.gitignore`) | Downloaded local skill packages |
