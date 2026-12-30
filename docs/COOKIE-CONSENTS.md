# Cookie consents: seeing what visitors chose (draft flow)

Status: **draft**. The cookie banner (Consenti) works today, but each visitor's choice is saved only
in their own browser. Once Supabase is set up, every choice is also saved as an anonymous record that
the Avardian team can see at **/admin/** (Cookie consents, in the Avardian Console).

## What is recorded
One row each time a visitor clicks Accept all, Reject all or Save choices (including later changes):

| Column | Example | Meaning |
| --- | --- | --- |
| `created_at` | 28 Dec 2026, 13:46 | When they chose |
| `action` | `accept_all`, `reject_all`, `custom`, `update` | Which button (`update` = changed an earlier choice) |
| `functional`, `analytics` | true / false | What they allowed |
| `gpc` | true / false | Their browser sent a "do not sell or share" privacy signal |
| `page` | `/services/` | Where they chose |
| `visitor_id`, `consent_id` | `visi_…`, `cons_…` | Random IDs made by the banner, so repeat choices by the same browser can be grouped |

No name, email, IP address or browser details are stored. The website can only **add** rows;
reading them needs an admin sign-in (row level security in `supabase/schema.sql`).

## Seeing the choices: Avardian Console, Cookie consents
- Sign in with the same Supabase admin account as the subscribers flow.
- **Totals** for the chosen period, based on each visitor's latest choice: visitors, % who allowed
  Analytics, % who allowed Functional, and how many accepted all / rejected all / chose categories.
- **Table** of every choice, newest first, filter by period and by choice.
- **Download CSV** of what is shown (for audits or proof of consent).
- Hidden from search engines and not linked anywhere on the site.

Until Supabase is connected the page shows "Supabase isn't connected yet".

## Switching it on
Same steps as `docs/SUBSCRIBERS-FLOW.md` section 2 (one Supabase project serves both):
1. Run `supabase/schema.sql` in the Supabase SQL Editor (it creates `cookie_consents` and the
   `cookie_consents_latest` view along with the subscriber tables; safe to run again).
2. Add admins to `public.admins`.
3. Put the Project URL and anon public key in `src/_data/settings.json` (`supabaseUrl`, `supabaseAnonKey`).
4. Rebuild and deploy. Accept the cookie banner once on the live site, then check the row appears
   in the console under Cookie consents.

## Before going live
- Add one sentence to the Cookie Policy (Terms, section C4), for legal review, such as:
  "When you make or change a cookie choice we keep an anonymous record of it (a random ID, your
  choice, the date and the page) as proof of consent."
- Decide how long to keep records (for example 2 years) and, if wanted, schedule a Supabase job:
  `delete from public.cookie_consents where created_at < now() - interval '2 years';`
- The page shows the newest 5,000 choices per period; pick a shorter period, or export, for more.
