// The pinned v5 client always reads location.search. Keep its endpoint empty
// and auto-start off until every hit (including custom events) is filtered.
(() => {
  'use strict';
  const client = window.goatcounter;
  if (!client?.get_data || !client.no_onload) return;
  const tag = document.querySelector('script[data-goatcounter]');
  const allowed = {
    utm_source: ['google', 'yandex', 'bing', 'vk', 'telegram', 'facebook', 'instagram', 'pinterest', 'youtube', 'enot_website', 'qr'],
    utm_medium: ['organic', 'referral', 'social', 'email', 'qr', 'cpc'],
    utm_campaign: ['home', 'apps', 'worksheets', 'generator', 'schetenot', 'zadachenot', 'speakenot', 'zachetenot']
  };
  const incoming = new URLSearchParams(location.search);
  const clean = new URLSearchParams();
  for (const [key, values] of Object.entries(allowed)) {
    const labels = incoming.getAll(key);
    if (labels.length === 1 && values.includes(labels[0])) clean.set(key, labels[0]);
  }
  const query = clean.size ? '?' + clean.toString() : '';
  const original = client.get_data;
  client.get_data = vars => {
    const data = original(vars);
    data.q = query;
    if (data.r) {
      try { data.r = new URL(data.r).origin; } catch { data.r = ''; }
    }
    return data;
  };
  client.endpoint = tag.dataset.countEndpoint;
  const start = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', start);
    client.count();
    client.bind_events();
  };
  document.addEventListener('visibilitychange', start);
  start();
})();
