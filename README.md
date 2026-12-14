# RoadMate Admin (v2, Dec 2026)

The owner-only control panel for the new RoadMate app.

Live: https://mdnurdeen.github.io/roadmate-admin/

## Sections

- **Live**: map of jobs happening now, helpers online and live positions during a job; alerts for jobs that look stuck. Refreshes every 15 seconds.
- **Requests**: search every job; open one for its full timeline (offers, match, arrival, price changes, who tapped Done, ratings, reports). Cancel or mark done a stuck job.
- **People**: search everyone; profile, email, car, ratings, reports, jobs. Warn, pause, ban, unpause, mark helpers verified.
- **Safety**: reports to handle, flagged accounts, low ratings and problems raised.
- **Numbers**: 7, 30 or 90 days of requests, match rate, wait, money, cancellations, kinds of help, top helpers.

## Access

Sign in with your RoadMate account (Google or email and password). Only emails in the
`admin_allowlist` table can see anything. The lock is in the database: every
`admin_*` function refuses anyone else. Only the public key is in this repo.
Chat message text is never shown, only how many messages a job had.

## Setup

Run `supabase-admin-v2.sql` once in the Supabase SQL Editor (already run on Dec 13, 2026).
`old-supabase-admin-v1.sql` is the old panel's file, kept for reference.
