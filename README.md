# RoadMate Admin

Owner-only admin panel for RoadMate, in its own repository, separate from
the driver app (MdNurdeen/roadmate).

Live (once published): https://mdnurdeen.github.io/roadmate-admin/

## Access

- Login first: same email + password as the RoadMate app (Supabase auth).
- Only `mohammednurdeen01@gmail.com` and `nurankhe786@gmail.com` can see
  data. The lock is server-side: `supabase-admin.sql` creates an
  `admin_allowlist` table no client can read, plus a SECURITY DEFINER
  `admin_dashboard()` RPC that raises `not an admin` for everyone else.
  A non-admin driver who signs in gets zero data.
- No service-role/secret key is in this repo; only the public publishable
  key, same as the driver app.
- Read-only v1: nothing can be edited, deleted, or banned from here.
- Chat message text is never shown, only message counts. Exact request
  coordinates are never returned.

## Setup (one time)

1. Run `supabase-admin.sql` once in the Supabase SQL editor for project
   neardriver. Safe to re-run.
2. Publish this repo with GitHub Pages (branch `main`, root).
3. Open the live link, log in, then Add to Home Screen for its own icon.

## What it shows (a1)

- **Overview** — signups (total/today/week), live + alert-shift drivers,
  requests (total/open/in progress/completed/cancelled/expired),
  completed offer value + average, average rating, reports, blocks.
- **Drivers** — everyone who signed up: name, email, platform, joined,
  vehicle incl. plate, help offered, rating, helps given, requested /
  completed-as-helper / cancellations, verified, Terms date, live/alert
  status. Tap a driver for their full record. Search, platform filter,
  date range, sort, CSV export.
- **Requests** — the whole record: who requested, who helped, help type,
  offer, note, status, times, duration, cancel/reopen who+role+reason,
  ratings both ways, chat message count. Tap for the timeline.
  Status filter chips, search, date range, sort, CSV export.
- **Cancelled** — who cancelled (requester vs helper), reason, outcome
  after, reason filter, frequent cancellers.
- **Reports** — reports (who → whom, reason, note, linked request) and
  blocks.

Not in v1: ban/unban, edit/delete, message a driver, payments, live map,
chat text.
