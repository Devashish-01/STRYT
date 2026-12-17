# Database changes that waited for the Android update

**Empty since 2026-12-17.** The six migrations that were parked here moved into `supabase/migrations/` as
`20261217100100`–`20261217100600` (same content, new timestamps; rollbacks in `supabase/rollbacks/` and tests in
`supabase/tests/` renamed to match). They are applied to staging and to the Azure production backend
(`api.stryt.in`); see [`APPLY_LOG.md`](../APPLY_LOG.md). They are **not** applied to the hosted project
`gnswxlfmcwyhmzlfipql`, which only the old Android app (1.0.118 and earlier builds) still reaches: each one breaks
something in that app.

| Migration now | What it would break in the old app |
|---|---|
| `20261217100100_sec_02_anonymous_requests_privacy.sql` | A user can no longer see or manage their own anonymous requests |
| `20261217100200_sec_18_upi_id_masking_and_payment_rpc.sql` | UPI payments: the app reads the seller's UPI ID from the listing row |
| `20261217100300_sec_23_story_audience_privacy.sql` | Close-friends stories stop showing to the friends on the list |
| `20261217100400_sec_24_poll_votes_privacy.sql` | Poll results show only the viewer's own vote |
| `20261217100500_sec_35_pg_invite_csprng_and_ratelimit.sql` | A wrong PG join code looks like it was accepted |
| `20261217100600_revoke_anon_user_content_reads.sql` | Signed-out browsing shows errors instead of content |

The React Native app (`mobile/`) must follow the handoff list in
[`PUBLIC_RELEASE_PROGRESS.md`](../../archive/docs/plans/PUBLIC_RELEASE_PROGRESS.md#mobile-agent-handoff) before it
ships against `api.stryt.in`.
