(function () {
  'use strict';
  const id = 'G-B2SLSJ6YWD';
  const key = 'kemcy_analytics_consent_v1';
  const maxAge = 180 * 24 * 60 * 60 * 1000;
  const panel = document.getElementById('analytics-panel');
  let started = false;
  function readChoice() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && Date.now() - saved.time < maxAge &&
          (saved.value === 'allow' || saved.value === 'deny')) return saved.value;
    } catch (_) {}
    return null;
  }
  function saveChoice(value) {
    try { localStorage.setItem(key, JSON.stringify({value: value, time: Date.now()})); } catch (_) {}
  }
  function startAnalytics() {
    if (started) return;
    started = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
    window.gtag('consent', 'update', {analytics_storage:'granted'});
    window.gtag('js', new Date());
    window.gtag('config', id, {allow_google_signals:false, allow_ad_personalization_signals:false});
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(tag);
  }
  function deleteAnalyticsCookies() {
    const paths = new Set(['/', location.pathname, location.pathname.replace(/[^/]*$/, '')]);
    paths.forEach(function (path) {
      document.cookie.split(';').forEach(function (cookie) {
        const name = cookie.split('=')[0].trim();
        if (!/^_ga(?:_|$)/.test(name)) return;
        document.cookie = name + '=; Max-Age=0; path=' + path + '; SameSite=Lax';
        document.cookie = name + '=; Max-Age=0; path=' + path + '; domain=' + location.hostname + '; SameSite=Lax';
      });
    });
  }
  document.getElementById('analytics-allow').addEventListener('click', function () {
    saveChoice('allow');
    panel.hidden = true;
    startAnalytics();
  });
  document.getElementById('analytics-deny').addEventListener('click', function () {
    saveChoice('deny');
    panel.hidden = true;
    window['ga-disable-' + id] = true;
    deleteAnalyticsCookies();
    if (started) location.reload();
  });
  document.getElementById('analytics-settings').addEventListener('click', function () {
    panel.hidden = false;
    document.getElementById('analytics-deny').focus();
  });
  // Event distinct from GA4's automatic outbound "click".
  // Incoming UTM attribution is handled by GA4 on the original page URL.
  // No Analytics tag loading or event transmission before explicit consent.
  document.addEventListener('click', function (event) {
    const link = event.target.closest && event.target.closest('a[data-platform]');
    if (!link || !started || window['ga-disable-' + id] || typeof window.gtag !== 'function') return;
    window.gtag('event', 'kemcy_link_click', {
      destination_platform: link.dataset.platform,
      release_slug: link.dataset.release,
      link_placement: link.dataset.placement,
      link_kind: link.dataset.kind,
      link_url: link.href
    });
  });
  const choice = readChoice();
  if (choice === 'allow') startAnalytics();
  else {
    window['ga-disable-' + id] = true;
    deleteAnalyticsCookies();
    if (choice !== 'deny') panel.hidden = false;
  }
})();
