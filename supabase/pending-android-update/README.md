# Database changes that wait for the Android update

These six migrations are written and tested but **must not be applied until the new Android build is live on Google Play and most users have it**. Each one breaks something in the installed app (1.0.118), which cannot update over the air.

| File | What it would break in the old app |
|---|---|
| `20261216100200_sec_02_anonymous_requests_privacy.sql` | A user can no longer see or manage their own anonymous requests |
| `20261216101800_sec_18_upi_id_masking_and_payment_rpc.sql` | UPI payments: the app reads the seller's UPI ID from the listing row |
| `20261216102300_sec_23_story_audience_privacy.sql` | Close-friends stories stop showing to the friends on the list |
| `20261216102400_sec_24_poll_votes_privacy.sql` | Poll results show only the viewer's own vote |
| `20261216103500_sec_35_pg_invite_csprng_and_ratelimit.sql` | A wrong PG join code looks like it was accepted |
| `20261216105000_revoke_anon_user_content_reads.sql` | Signed-out browsing shows errors instead of content |

When the owner says the update is out: move each file into `supabase/migrations/` with a new timestamp, rename its rollback in `supabase/rollbacks/` to match, move its test from `tests/` here to `supabase/tests/`, then apply staging first and production second as usual.
