# Avardian Cyber Security Services: Website + CMS

A fast static site (Eleventy) with **Decap CMS** at `/admin` and **Google Analytics 4** built in. Hosted on Netlify.

## Pages (21)
- Home
- Services overview, plus **9 service detail pages** (`/services/<id>/`), generated automatically from the CMS
- Sectors · For Colleges · GRC & Standards · How we work
- Insights (blog) with article pages · Contact (Netlify form) · Privacy & Cookies · Thank-you · 404

## Design & animation
A light, readable content area with dark hero, call-to-action and footer sections, all in the brand palette. The animations are modelled on popular 21st.dev patterns, written in plain CSS/JS with no framework:
a network canvas with travelling packets, flashing grid cells, spotlight beams, animated gradient text, a shimmer button,
a console card with a rotating border beam, spotlight cards that follow the pointer, blur-fade scroll reveals,
a frameworks marquee and an animated process timeline. All motion is switched off for visitors who set "reduce motion".

Accessibility: an axe-core scan of the main pages against WCAG 2.1 AA reports no violations.

## What the CMS can edit (`/admin`)
- **Insights (Blog)**: write, schedule and publish articles with cover images
- **Website Pages**: every heading and paragraph on Home, all 9 services, For Colleges
- **Site Settings**: contact email/phone/WhatsApp, navigation, SEO description and the **Google Analytics ID**

Each save commits to GitHub and Netlify republishes the site in about a minute.

## Go-live (one-time setup, about 15 minutes)
1. **Push to GitHub.** The repo is `Rookiezz-Solution/avardian`.
2. **Netlify.** Choose *Add new site → Import from Git*, pick the repo. The build settings are already in `netlify.toml`.
3. **CMS login.**
   - In GitHub: *Settings → Developer settings → OAuth Apps → New*. Set the callback URL to `https://api.netlify.com/auth/done`.
   - In Netlify: *Site configuration → Access & security → OAuth → Install provider → GitHub*, then paste the Client ID and Secret.
   - Edit `src/admin/config.yml` and check `repo: Rookiezz-Solution/avardian`.
   - Anyone with write access to the repo can now log in at `https://yoursite/admin/`.
4. **Google Analytics.**
   - In analytics.google.com: create a GA4 property and a Web data stream, then copy the Measurement ID (`G-XXXXXXXXXX`).
   - In `/admin`: go to *Site Settings → Google Analytics 4 Measurement ID*, paste it and publish.
5. **Domain.** In Netlify, open *Domain management* and add your domain. HTTPS is automatic.
6. **Contact form.** In Netlify, open *Forms → contact → Notifications* and add an email notification to `contact.avardian@gmail.com`.

## Analytics details
- GA4 loads with **Consent Mode v2**: nothing is stored until the visitor clicks *Accept*. The privacy page explains this.
- Events tracked automatically: `cta_click` (with button label), `contact_click` (email / phone / WhatsApp), `form_submit`, `generate_lead` (thank-you page).
  In GA4, mark `generate_lead` as a **Key event** to track enquiries as conversions.

## Local development
```bash
npm install
npm start                # site at http://localhost:8080
npx decap-server         # in a 2nd terminal, then open http://localhost:8080/admin/ to edit locally
```

## Hosting on GitHub Pages

1. Create an empty repository `Rookiezz-Solution/avardian` on GitHub and push this project to its `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/pages.yml`, which builds the site and publishes it to
   `https://rookiezz-solution.github.io/avardian/`.

The GitHub Pages deploy currently publishes **only the home page** (`ONE_PAGE=1`): the menu jumps to
sections of the home page, service cards open an email, and old page URLs redirect home. All other pages
stay in `src/` and build normally; to publish them again, follow the comment in `pages.yml`.

## Hosting on Vercel

1. In Vercel choose **Add New → Project**, import the GitHub repository, and keep the settings from `vercel.json`
   (build `npm run build`, output `_site`).
2. Every push to `main` redeploys; pull requests get preview URLs.

## Contact form on GitHub Pages / Vercel

Netlify Forms only work when the site is hosted on Netlify. On any other host the contact form opens the
visitor's email app with the message filled in, addressed to the email in `src/_data/settings.json`.
If the site later moves to Netlify on a custom domain, set `"formHost": "netlify"` in `settings.json`.

The `/admin` CMS logs in through Netlify's GitHub OAuth, so it needs a Netlify site (free) for login even
when the public site is hosted on GitHub Pages or Vercel.
