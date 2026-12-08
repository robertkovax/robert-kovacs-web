(() => {
  'use strict';

  const config = document.currentScript?.dataset;
  const measurementId = config?.measurementId;
  if (!/^G-[A-Z0-9]+$/.test(measurementId || '')) return;
  if (!(config.hosts || '').split(',').includes(window.location.hostname)) return;
  if (document.getElementById('rk-ga4-tag')) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });

  const tag = document.createElement('script');
  tag.id = 'rk-ga4-tag';
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
  document.head.appendChild(tag);
})();
