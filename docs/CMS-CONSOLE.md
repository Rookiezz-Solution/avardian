# Avardian Console (temporary CMS)

The website's content is edited in the Avardian Console at
**https://rookiezz-solution.github.io/avardian/admin/**.
This console is temporary: the plan is to move content management to Supabase later.

Every save is a commit to the `main` branch of `Rookiezz-Solution/avardian`, and GitHub Actions
republishes the site in about a minute.

## Signing in (current method: GitHub access token)

1. You need a GitHub account with write access to the `Rookiezz-Solution/avardian` repository.
2. On GitHub, go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
3. Set **Resource owner** to `Rookiezz-Solution`, **Repository access** to *Only select repositories → avardian*,
   and under **Repository permissions** set **Contents** to *Read and write*. Choose an expiry date.
4. Copy the token, open the console, choose **Sign In Using Access Token** and paste it.
   Keep the token private, like a password. Revoke it on GitHub if it is ever exposed.

## What you can edit

| Section | What it changes |
| --- | --- |
| News & Updates | Announcements, articles, events and downloads on /news/, and the mascot's news board |
| Pages | Home page text, services, colleges, inner pages, DPDP self-assessment questions, partners carousel |
| Chat assistant | Greeting, buttons shown when the chat opens, every answer (topics with keywords, links and follow-up buttons), the hint in the typing box |
| Settings | Contact details, legal entity name, navigation, Google Analytics ID, form endpoint, mascot settings |

Services marked **Coming soon** appear in menus and lists with a badge but get no page, form option or chat answer
until the box is unticked.

## Optional: username-and-password sign-in

If editors without GitHub accounts need access before the Supabase move, Sveltia CMS Additions adds username and
password sign-in with admin, editor and viewer roles. It runs free on Cloudflare Workers.
Setup guide: https://sveltiacms.app/en/docs/additions/setup

Once its Worker is deployed and its URL turned on, add two lines under `backend:` in `src/admin/config.yml`:

```yaml
  auth_type: additions
  base_url: https://<your-worker>.workers.dev
```

Then open the console, choose **Use Admin Secret**, and follow the setup wizard.
