(() => {
  'use strict';

  const config = document.currentScript?.dataset;
  const measurementId = config?.measurementId;
  if (!/^G-[A-Z0-9]+$/.test(measurementId || '')) return;

  const allowedHost = (config.hosts || '').split(',').includes(window.location.hostname);
  const banner = document.getElementById('analytics-consent');
  const settings = document.getElementById('analytics-settings');
  const accept = document.getElementById('analytics-accept');
  const reject = document.getElementById('analytics-reject');
  if (!banner || !settings || !accept || !reject) return;

  const storageKey = 'robert-kovacs-analytics-consent-v1';
  const consentLifetime = 180 * 24 * 60 * 60 * 1000;
  const disableKey = 'ga-disable-' + measurementId;
  let started = false;
  let returnFocus = false;

  function readConsent() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      const age = Date.now() - saved?.updatedAt;
      if (['accepted', 'rejected'].includes(saved?.choice) && age >= 0 && age < consentLifetime) return saved.choice;
    } catch {
      // Storage may be unavailable; ask again instead of assuming consent.
    }
    return null;
  }

  function clearAnalyticsCookies() {
    try {
      const names = document.cookie.split(';').map(cookie => cookie.trim().split('=')[0]);
      const hostParts = window.location.hostname.split('.');
      const domains = ['', ...hostParts.slice(0, -1).map((_, index) => hostParts.slice(index).join('.'))];
      for (const name of names.filter(name => /^(?:_ga(?:_|$)|_gid$|_gat(?:_|$))/.test(name))) {
        for (const path of ['/', '/academia', '/industry']) {
          for (const domain of domains) {
            document.cookie = `${name}=; Max-Age=0; Path=${path}${domain ? '; Domain=' + domain : ''}; SameSite=Lax`;
          }
        }
      }
    } catch {
      // Cookie access can be blocked in local file previews or browser settings.
    }
  }

  function startAnalytics() {
    if (started || !allowedHost) return;
    started = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    window.gtag('consent', 'update', {analytics_storage: 'granted'});
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
    document.head.appendChild(tag);
  }

  function applyConsent(choice) {
    const accepted = choice === 'accepted';
    window[disableKey] = !accepted;
    banner.hidden = choice === 'accepted' || choice === 'rejected';
    if (accepted) {
      startAnalytics();
    } else {
      clearAnalyticsCookies();
      // Reload after withdrawal to unload Google's code and stop pending events.
      if (started) window.location.reload();
    }
  }

  function choose(choice) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({choice, updatedAt: Date.now()}));
    } catch {
      // The current page still respects the choice when it cannot be saved.
    }
    applyConsent(choice);
    if (returnFocus) settings.focus();
    returnFocus = false;
  }

  accept.addEventListener('click', () => choose('accepted'));
  reject.addEventListener('click', () => choose('rejected'));
  settings.addEventListener('click', () => {
    banner.hidden = false;
    returnFocus = true;
    reject.focus();
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) applyConsent(readConsent());
  });
  settings.hidden = false;
  applyConsent(readConsent());
})();
