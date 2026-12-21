# Avardian Cyber Security Services: Website + CMS

A fast static site (Eleventy) with **Sveltia CMS** at `/admin`, **Google Analytics 4** (consent-based),
a **Talk to Avardian** enquiry form, a **DPDP readiness self-assessment**, a built-in **chat assistant**
and a **News & Updates** section. Hosted on GitHub Pages: https://rookiezz-solution.github.io/avardian/

## Pages
- Home · Services (filter + search) and 9 service pages · Sectors · GRC & Standards · For Colleges · How we work
- **DPDP self-assessment** (`/dpdp-assessment/`): 31 questions across 9 areas of the DPDP Act, 2023, with a score,
  per-area results, prioritised next steps, print/PDF, and "Discuss my results" (sends a summary with an enquiry).
  Answers stay in the visitor's browser unless they choose to share them.
- **News & Updates** (`/news/`): featured story, category filters, search; articles support images, links,
  downloadable attachments (PDF, Word, Excel, PowerPoint, ZIP, images, video) and share buttons.
- Contact · Privacy Policy (`/privacy-policy/`) · Terms of Service (`/terms/`) · 404
- Old URLs (`/insights/…`, `/privacy/`) redirect to the new pages.

## Site-wide features
- **Fixed header** with a promo bar that tucks away on scroll, a Services mega-menu and a "New" badge.
- **Floating "Talk to Avardian" button** on every page. It opens the 3-step enquiry form in a dialog
  (on the Contact page it jumps to the form), and steps aside while a form is already on screen.
- **Chat assistant** (bottom-right): automated, rule-based answers about services, DPDP, ISO 27001 and more,
  with links and a hand-off to the enquiry form or WhatsApp. It runs in the browser; nothing typed is sent anywhere.
- **Footer**: Partnerships & Clients strip (appears once clients are added in the CMS), social icons
  (appear once a URL is added), Privacy Policy and Terms links, cookie settings.

## Enquiry form (FormSubmit)
Submissions are posted to `formEndpoint` in `src/_data/settings.json`
(default `https://formsubmit.co/ajax/contact.avardian@gmail.com`).
- **One-time activation:** the first enquiry triggers an email from FormSubmit to that inbox. Click the activation
  link in it; until then, visitors see "Email instead" and "WhatsApp instead" buttons with their details filled in.
- Optional: after activating, FormSubmit gives you a random alias. Put it in place of the email address in
  `formEndpoint` so the address is not visible in the page source.
- Leave `formEndpoint` empty to make the form open the visitor's email app instead.

## CMS (`/admin`)
Open https://rookiezz-solution.github.io/avardian/admin/ and choose **Sign In Using Access Token**.
Create the token on GitHub: *Settings → Developer settings → Fine-grained tokens → Generate new token*,
repository access **Only select repositories → Rookiezz-Solution/avardian**, permission **Contents: Read and write**.
Every save is a commit to `main`; the site republishes in about a minute.

What editors can change:
- **News & Updates**: title, date, category, cover image, body (images, links, tables), attachments,
  related links, external link button, featured flag, draft flag.
- **Website Pages**: home page sections, services (filter tags, who it's for, outcomes, FAQs, related services), For Colleges,
  **Inner page sections** (sector explorer, GRC journey and framework explorer, colleges, how we work, contact FAQs, "I need to…" guide),
  **DPDP self-assessment** questions, **Chat assistant** answers, **Partnerships & Clients** (logos, names, links).
- **Site Settings**: contact details, social media links, legal entity name, promo bar, navigation,
  form endpoint, GA4 ID.

## Analytics
Add the GA4 Measurement ID in Site Settings. GA4 then loads with Consent Mode v2: nothing is stored until the
visitor clicks *Accept*. Events: `cta_click`, `contact_click`, `enquiry_open`, `form_step`, `generate_lead`
(mark as a Key event), `form_error`, `chat_open`, `chat_question`, `dpdp_start`, `dpdp_complete`, `dpdp_share`,
`dpdp_teaser_complete`, `filter`, `file_download`, `share`.

## Local development
```bash
npm install
npm start                # site at http://localhost:8080
```

## Hosting on GitHub Pages
Every push to `main` runs `.github/workflows/pages.yml`, which builds the site, rewrites links so they work under
`/avardian/`, and publishes it. (Repository *Settings → Pages → Source* must be **GitHub Actions**.)
`node scripts/make-offline.mjs` with no argument builds a copy that opens from disk (without the CMS).

## Legal pages
The Privacy Policy and Terms of Service are written for this website and India's DPDP Act, but they are templates:
add the legal entity name and address in Site Settings and have them reviewed by your legal adviser.
