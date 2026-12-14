# Avardian Cyber Security Services: Website + CMS

A fast static site (Eleventy) with **Decap CMS** at `/admin` and **Google Analytics 4** built in. Hosted on Netlify.

## Pages
Home · Services · For Colleges · Insights (blog) · Contact (Netlify form) · Privacy & Cookies · Thank-you

## What the CMS can edit (`/admin`)
- **Insights (Blog)**: write, schedule and publish articles with cover images
- **Website Pages**: every heading and paragraph on Home, all 9 services, For Colleges
- **Site Settings**: contact email/phone/WhatsApp, navigation, SEO description and the **Google Analytics ID**

Each save commits to GitHub and Netlify republishes the site in about a minute.

## Go-live (one-time setup, about 15 minutes)
1. **Push to GitHub.** Create a repo (e.g. `avardian-website`) and push this folder.
2. **Netlify.** Choose *Add new site → Import from Git*, pick the repo. The build settings are already in `netlify.toml`.
3. **CMS login.**
   - In GitHub: *Settings → Developer settings → OAuth Apps → New*. Set the callback URL to `https://api.netlify.com/auth/done`.
   - In Netlify: *Site configuration → Access & security → OAuth → Install provider → GitHub*, then paste the Client ID and Secret.
   - Edit `src/admin/config.yml` and set `repo: YOUR-GITHUB-USERNAME/avardian-website`.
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
