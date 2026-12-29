# Avardian Console (temporary CMS)

The website's content is edited in the Avardian Console at
**https://avardian.com/admin/**.
This console is temporary: the plan is to move content management to Supabase later.

Every save is a commit to the `main` branch of `Rookiezz-Solution/avardian`, and GitHub Actions
rebuilds the site and uploads it to Hostinger in about two minutes.

## Signing in: admin email and password

Open https://avardian.com/admin/, choose **Sign in with email**, and enter the admin email
(admin.avardian@gmail.com) and its password. It is the same Supabase login as the cookie-choices and
subscribers pages. Editors never need a GitHub account.

How it works: the sign-in window (`src/cms-auth/auth.php`, PHP on Hostinger) checks the email and password with
Supabase Auth and that the account is listed in `public.admins`. Only then does it hand the console the site's
content key, so saves can be stored and published. Wrong passwords and non-admin accounts are refused.

### Adding or removing an editor
- Add: Supabase → **Authentication → Users → Add user** (tick Auto Confirm), then in SQL Editor:
  `insert into public.admins (user_id) select id from auth.users where email = '<their email>';`
- Remove: `delete from public.admins where user_id = (select id from auth.users where email = '<their email>');`
- Reset a password: Supabase → Authentication → Users → the user → **Reset password** / set a new one.

### One-time setup (website team)
The console saves through a content key (a GitHub fine-grained token, `avardian` repository only,
Contents: Read and write). It is kept on Hostinger in `avardian-console-config.php`, next to `public_html`,
never in the code. See docs/HOSTINGER.md, step 2. If it expires, put a new one in that file; editors notice
nothing except that saving stops until then.

## What you can edit

| Section | What it changes |
| --- | --- |
| News & Updates | Announcements, articles, events and downloads on /news/, and the mascot's news board |
| Pages | Home page text, services, colleges, inner pages, DPDP self-assessment questions, partners carousel, testimonials (hidden until "Show on website" is ticked) |
| Chat assistant | Greeting, buttons shown when the chat opens, every answer (topics with keywords, links and follow-up buttons), the hint in the typing box |
| Settings | Contact details, legal entity name, navigation, Google Analytics ID, form endpoint, mascot settings |

Services marked **Coming soon** appear in menus and lists with a badge but get no page, form option or chat answer
until the box is unticked.
