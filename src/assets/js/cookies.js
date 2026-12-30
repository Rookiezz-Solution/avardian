/* Cookie consent, managed by Consenti (open source, Apache 2.0, served from this site).
   Nothing optional runs until the visitor chooses. Their choice is mirrored into the
   keys the rest of the site already reads: av-consent (analytics) and av-functional. */
(() => {
  if (!window.Consenti) return;
  const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
  // Links inside the banner are built from the footer's own Terms link, so they also work in the offline copy
  const termsLink = [...document.querySelectorAll('.foot a')].find(a => /^Terms/.test(a.textContent.trim()));
  const policy = (termsLink?.getAttribute('href') || '/terms/').replace(/#.*$/, '') + '#cookie-policy';

  const widget = new Consenti.ConsentiSetup({
    compliance: { type: 'opt-in' },
    hidePoweredBy: true,
    core: {
      storage: 'localStorage',
      cookieName: 'av-cookie-consent',
      theme: {
        colorBg: '#FFFFFF', colorText: '#0F1338', colorTextMuted: '#4A5578',
        colorPrimary: '#2563EB', colorPrimaryText: '#FFFFFF',
        colorSecondary: '#FFFFFF', colorSecondaryText: '#191970', colorSecondaryBorder: '#C7D2FE',
        colorBorder: '#DCE3F5', colorAccent: '#0EA5E9', colorAccentText: '#FFFFFF',
        colorOverlay: 'rgba(15,19,56,.55)',
        fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        fontWeightHeading: '700', borderRadius: '16px', borderRadiusBtn: '999px',
        shadow: '0 18px 50px rgba(15,19,56,.22)',
        toggleBgOn: '#2563EB', zBanner: '95', zOverlay: '96', zModal: '97'
      }
    },
    profileOverride: {
      enhanceAccessibility: true,
      cookies: { ad_storage: null, personalization_storage: null },
      mainBanner: {
        position: 'left-bottom',
        heading: 'Cookies on this site',
        headingTag: 'h2',
        htmlText: `Optional cookies help us remember what you have already seen and understand how the site is used. Nothing optional is set until you choose. <a href="${policy}">Cookie Policy</a>`,
        buttons: {
          '*': null,
          'reject-optional': { text: 'Reject all', style: 'secondary', action: 'custom', cookies: '!' },
          'manage-preferences': { text: 'Choose', style: 'secondary', action: 'manage' },
          'accept-all': { text: 'Accept all', style: 'primary', action: 'custom', cookies: '*' }
        }
      },
      preferenceModal: {
        heading: 'Cookie settings',
        htmlText: `Choose which optional cookies we may use. You can change this at any time from "Cookie settings" in the footer. <a href="${policy}">Cookie Policy</a>`,
        buttons: {
          '*': null,
          'reject-optional': { text: 'Reject all', style: 'secondary', action: 'custom', cookies: '!' },
          'save-preferences': { text: 'Save choices', style: 'secondary', action: 'submit' },
          'accept-all': { text: 'Accept all', style: 'primary', action: 'custom', cookies: '*' }
        },
        categories: {
          '*': null,
          necessary: { heading: 'Strictly necessary', htmlText: 'Keep the site secure and remember your cookie choice. Always on.', legalBasis: 'mandatory', cookies: ['security_storage'] },
          functional: { heading: 'Functional', htmlText: 'Remember what you have already seen, such as news you have read and our mascot\'s greeting.', legalBasis: 'consent', cookies: ['functionality_storage'] },
          analytics: { heading: 'Analytics', htmlText: 'Google Analytics, to understand how visitors use the site so we can improve it.', legalBasis: 'consent', cookies: ['analytics_storage'] }
        }
      }
    }
  });
  window.avConsent = widget;

  // Consenti sends its events on window. Mirror the choice for the rest of the site and Google Analytics (Consent Mode v2)
  const sync = () => {
    if (!widget.hasConsent()) return;
    const analytics = widget.isCookieGranted('analytics_storage') ? 'granted' : 'denied';
    const functional = widget.isCookieGranted('functionality_storage') ? 'granted' : 'denied';
    store('av-consent', analytics); store('av-functional', functional);
    if (functional !== 'granted') store('av-news-seen', null);
    window.gtag && gtag('consent', 'update', { analytics_storage: analytics });
  };
  const visible = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const shown = () => document.body.classList.toggle('cookie-open', [...document.querySelectorAll('.consenti-banner, .consenti-modal')].some(visible));
  // Once Supabase is set up (settings.json), each saved choice is also recorded as an anonymous row in
  // cookie_consents, so the team can see choices in the console (Cookie consents). Until then nothing leaves the browser.
  const record = d => {
    const B = window.AV_BACKEND || {};
    if (!B.supabaseUrl || !B.supabaseAnonKey || !d || d.fromBroadcast || !d.visitorId) return;
    const c = d.consentJson || {};
    const row = {
      visitor_id: d.visitorId, consent_id: d.consentId || null,
      action: ['accept_all', 'reject_all', 'custom', 'update'].includes(d.consentAction) ? d.consentAction : 'custom',
      functional: c.functionality_storage === 'granted', analytics: c.analytics_storage === 'granted',
      gpc: !!d.gpcDetected, page: location.pathname.slice(0, 500)
    };
    fetch(`${B.supabaseUrl.replace(/\/$/, '')}/rest/v1/cookie_consents`, {
      method: 'POST', keepalive: true,
      headers: { apikey: B.supabaseAnonKey, Authorization: `Bearer ${B.supabaseAnonKey}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row)
    }).catch(() => { /* recording is best effort; the choice itself is already saved in the browser */ });
  };
  addEventListener('consenti:consentSubmitted', e => { sync(); record(e.detail); setTimeout(shown, 0); });
  addEventListener('consenti:bannerVisibility', () => setTimeout(shown, 0));
  addEventListener('consenti:modalVisibility', () => setTimeout(shown, 0));
  widget.onReady(() => { sync(); shown(); });

  // "Cookie settings" buttons (footer, floating button, Privacy Policy) open the preferences
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-cookie-settings]')) return;
    e.preventDefault(); widget.showModal();
  });
})();
