/* GHV 121 – prøveside. Leser bare ett tall. Ingen tall eller dokumenter ligger i koden. */
'use strict';
const ARK = '1Pwss_SHCTYD-IqibcK7MgW5lVEJBZkSPZ3189JmkSqM';
const RETT = 'openid email https://www.googleapis.com/auth/spreadsheets.readonly';
const ADR = location.origin + location.pathname.replace(/index\.html$/, '');
const $ = id => document.getElementById(id);
const lager = {
  les(k) { try { return JSON.parse(localStorage.getItem('ghv.' + k)); } catch (e) { return null; } },
  sett(k, v) { try { v === null ? localStorage.removeItem('ghv.' + k) : localStorage.setItem('ghv.' + k, JSON.stringify(v)); } catch (e) {} }
};
const el = (t, tekst, kl) => { const e = document.createElement(t); if (tekst != null) e.textContent = tekst; if (kl) e.className = kl; return e; };
const knapp = (tekst, f) => { const b = el('button', tekst); b.type = 'button'; b.onclick = f; return b; };
const vis = (...n) => $('inn').replaceChildren(...n);
const kl = t => new Date(t).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
const klient = String(KLIENT_ID).trim();

function rad(ul, a, b) { const li = el('li'); li.append(el('span', a), el('span', b)); ul.append(li); }
const app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
rad($('sjekk'), 'Versjon', '2');
rad($('sjekk'), 'Åpnet som app', app ? 'Ja' : 'Nei, i nettleseren');
if (app) document.documentElement.classList.add('app');
for (let i = 1; i <= 40; i++) rad($('linjer'), 'Prøvelinje ' + i, String(i));

/* Innlogging: hele siden går til Google og tilbake. «stille» fornyer uten å spørre. */
function loggInn(stille) {
  const st = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  lager.sett('st', { st, stille, tid: Date.now() });
  const p = new URLSearchParams({ client_id: klient, redirect_uri: ADR, response_type: 'token', scope: RETT, state: st });
  if (stille) p.set('prompt', 'none');
  const hvem = lager.les('hvem'); if (hvem) p.set('login_hint', hvem);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p);
}
function svarFraGoogle() {
  if (!/(^#|&)(access_token|error)=/.test(location.hash)) return null;
  const p = new URLSearchParams(location.hash.slice(1)), v = lager.les('st');
  history.replaceState(null, '', ADR); lager.sett('st', null);
  if (!v || v.st !== p.get('state')) return { feil: 'Svaret fra Google passet ikke. Prøv igjen.' };
  if (p.get('error')) return { feil: p.get('error'), stille: v.stille };
  lager.sett('n', { t: p.get('access_token'), til: Date.now() + (Number(p.get('expires_in')) - 60) * 1000, stille: v.stille, fra: Date.now() });
  return { ok: true };
}
async function hent(url, t) {
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.kode = r.status; try { e.message = (await r.json()).error.message || e.message; } catch (x) {} throw e; }
  return r.json();
}
const visKnapp = tekst => vis(el('p', tekst), knapp('Logg inn med Google', () => loggInn(false)));

async function start() {
  if (!klient) return vis(el('p', 'Innlogging settes opp i del 2.'), el('p', 'Adressen du skal bruke hos Google da:', 'mut'), el('code', ADR));
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(klient)) return vis(el('p', 'Klient-ID-en ser ikke riktig ut. Den skal slutte på .apps.googleusercontent.com. Sjekk filen innstillinger.js.'));
  const s = svarFraGoogle();
  if (s && s.feil) return visKnapp(s.stille ? 'Automatisk fornyelse gikk ikke (' + s.feil + '). Logg inn på nytt.' : 'Innloggingen ble ikke fullført (' + s.feil + ').');
  const n = lager.les('n');
  if (!n) return visKnapp('Du er ikke logget inn.');
  if (Date.now() > n.til) { vis(el('p', 'Fornyer innloggingen …')); return loggInn(true); }
  vis(el('p', 'Henter tallet …'));
  try {
    if (!lager.les('hvem')) lager.sett('hvem', (await hent('https://openidconnect.googleapis.com/v1/userinfo', n.t)).email);
    const v = (await hent('https://sheets.googleapis.com/v4/spreadsheets/' + ARK + '/values/Follow!A1:C40?valueRenderOption=UNFORMATTED_VALUE', n.t)).values || [];
    const r = v.find(x => /^total$/i.test(String(x[0] || '').trim()) || /^total$/i.test(String(x[1] || '').trim()));
    if (!r || typeof r[2] !== 'number') throw new Error('Fant ikke raden TOTAL.');
    vis(el('p', 'Budsjett i alt', 'mut'), el('p', Math.round(r[2]).toLocaleString('nb-NO') + ' kr', 'tall'),
      el('p', 'Logget inn som ' + lager.les('hvem') + '. ' + (n.stille ? 'Fornyet automatisk' : 'Logget inn') + ' kl. ' + kl(n.fra) + ', varer til kl. ' + kl(n.til) + '.', 'mut'),
      knapp('Prøv fornyelse nå', () => loggInn(true)), knapp('Logg ut', () => { ['n', 'hvem'].forEach(k => lager.sett(k, null)); start(); }));
  } catch (e) {
    if (e.kode === 401) { lager.sett('n', null); return visKnapp('Innloggingen er utløpt.'); }
    if (e.kode === 403 || e.kode === 404) { const m = e.message; lager.sett('n', null); lager.sett('hvem', null); return vis(el('p', 'Google ga ikke tilgang til regnearket.'), el('p', m, 'mut'), knapp('Logg inn med Google', () => loggInn(false))); }
    vis(el('p', 'Tallet kunne ikke hentes.'), el('p', e.message, 'mut'), knapp('Prøv igjen', start));
  }
}
start();
