# Blog downloads, news subscribers and unsubscribes (draft flow)

Status: **draft**. The website pages and forms are built. Until Supabase is set up, every form is
emailed to the Avardian inbox. When the Supabase project exists, two values in `src/_data/settings.json`
switch the same forms to also save in the database.

Sending news emails is the client's own job (their email tool and marketing). The website only
collects subscribers and records unsubscribes.

## 1. The flows

### Blog: preview a PDF, request the full document
1. A visitor opens **/blog/** and picks a document. They see the first page(s) as images; the last
   preview page fades out with **Get the full PDF**.
2. They fill in name, email, organisation, optional phone, an optional **"Also send me news"** box,
   and the required **"I agree"** box. Submit stays disabled until "I agree" is ticked.
3. The request is emailed to the Avardian inbox (subject `PDF request: <document> from <name>`).
4. The Avardian team emails the PDF to the visitor.
5. With Supabase: the request is also saved in `pdf_requests`. If "Also send me news" was ticked, the
   person is added to `subscribers`. In the admin page the team marks each request **Sent**.

The full PDF is never uploaded to the website (anything on the site is public). Only preview images are.

### Subscribing
- **Subscribe box** in the footer of every page and on /blog/: email + required "I agree" box.
- Emailed to the inbox now (subject `New news subscriber: <email>`); with Supabase, saved in
  `newsletter_signups` and added to `subscribers` with status `subscribed`.

### Unsubscribing
1. Every news email the client sends must include an unsubscribe link to our site with the address:
   `https://www.avardian.com/unsubscribe/?email=<recipient's email>`
   - Brevo: `https://www.avardian.com/unsubscribe/?email={{ contact.EMAIL }}`
   - Mailchimp: `https://www.avardian.com/unsubscribe/?email=*|EMAIL|*`
   - Manual sending: put each person's address after `?email=`
2. The link opens **/unsubscribe/** with the email filled in. The person picks a reason (required)
   and can add a note, then clicks **Unsubscribe**.
3. Now: the request is emailed to the inbox (subject `Unsubscribe request: <email>`). The team removes
   that address from their mailing list.
4. With Supabase: the request is saved in `unsubscribes`, the person's status in `subscribers` becomes
   `unsubscribed` automatically, and it appears as a **new notification** in the admin page. No email
   is sent. Before every send, the team exports only `subscribed` addresses.

The page is hidden from search engines (`noindex`) and isn't linked in the menu.

## 2. Switching on Supabase (when the login details arrive)

1. Create a Supabase project (free plan is enough).
2. SQL Editor → paste `supabase/schema.sql` → Run.
3. Authentication → Users → **Add user → Create new user**: the admin's email and a strong password,
   with "Auto Confirm User" ticked. Then, in the SQL Editor, run (with that email):
   `insert into public.admins (user_id) select id from auth.users where email = '<admin email>';`
   Only users in `admins` can open the admin pages; anyone else who signs in sees nothing.
4. Project Settings → API: copy the **Project URL** and the **anon public** key into
   `src/_data/settings.json` as `supabaseUrl` and `supabaseAnonKey`. (The anon key is meant to be public;
   row level security only lets it add rows. Never put the `service_role` key in the website.)
5. Rebuild and deploy. Test one of each form and check the rows in Table Editor.

What changes for each form once the keys are set:

| Form | Saved in | Also emailed to the inbox? |
| --- | --- | --- |
| PDF request (blog) | `pdf_requests` | Yes, so the team can send the PDF |
| Subscribe box | `newsletter_signups` → `subscribers` | Yes |
| Unsubscribe page | `unsubscribes` → `subscribers.status` | No (shows in the admin page) |
| Talk to Avardian, Careers | not stored | Yes (unchanged) |

## 3. Admin view (to build with the credentials)

A small page at `/admin/subscribers/`, separate from the content console, signing in with Supabase Auth
(email + password). It will show:
- **New unsubscribes** (unseen) as notifications at the top, with email, reason and note; "Mark as seen".
- **Subscribers**: search, filter by status, and **Export CSV** of subscribed addresses for the email tool.
- **PDF requests**: newest first, with **Mark as sent**.

Optional: a Supabase Database Webhook on `unsubscribes` / `pdf_requests` can also email the team.

Cookie banner choices use the same Supabase project: see `docs/COOKIE-CONSENTS.md`.

## 4. Before going live
- Privacy Policy: mention news emails, PDF requests and how to unsubscribe (legal review).
- Keep proof of consent: the forms store `consent` and the time.
- Hosting move to Hostinger: the forms work the same; only the site address in the unsubscribe link changes.
