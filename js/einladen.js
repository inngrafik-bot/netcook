/* NETCOOK · Einladen (Lieferanten und Kolleg:innen) und Gründungspartner
   - Köche schicken ihren Lieferanten selbst eine Einladung über WhatsApp oder das Teilen-Menü
   - Wer über einen Einladungslink kommt, sieht eine Begrüßung; das Konto merkt sich, wer eingeladen hat
   - Die ersten 20 Lieferanten werden Gründungspartner (Abzeichen vergibt der Admin) */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var MAX_PARTNER = 20;
  var URL_BASIS = 'https://www.netcook.de/';

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function say(m) { if (typeof window.toast === 'function') window.toast(m); }
  function zaehle(e) { if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle(e); }

  /* ---------- Ankommen über einen Einladungslink ---------- */
  var params = new URLSearchParams(location.search);
  var von = (params.get('von') || '').replace(/[^a-f0-9]/gi, '').slice(0, 12);
  var fuer = params.get('fuer') === 'lieferant' ? 'lieferant' : (params.get('fuer') === 'koch' ? 'koch' : '');
  if (von || fuer) {
    try { localStorage.setItem('netcook_einladung', JSON.stringify({ von: von, fuer: fuer, am: new Date().toISOString().slice(0, 10) })); } catch (e) {}
    setTimeout(function () { zaehle('einladung_geoeffnet'); }, 1600);
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }
  function einladung() { try { return JSON.parse(localStorage.getItem('netcook_einladung') || 'null'); } catch (e) { return null; } }

  /* ---------- Freie Gründungspartner-Plätze ---------- */
  function freiePlaetze() {
    if (!N || !N.sb || !N.session()) return Promise.resolve(null);
    return N.sb.from('profiles').select('id', { count: 'exact', head: true }).eq('gruendungspartner', true)
      .then(function (r) { return r && r.error ? null : Math.max(0, MAX_PARTNER - (r.count || 0)); }, function () { return null; });
  }

  /* ---------- Begrüßung für Eingeladene (Startseite, nicht angemeldet) ---------- */
  var start = document.getElementById('v-start');
  var willkommen = el('div', { id: 'einladungWillkommen' });
  if (start) start.insertBefore(willkommen, start.firstChild);
  function willkommenZeichnen() {
    while (willkommen.firstChild) willkommen.removeChild(willkommen.firstChild);
    var e = einladung();
    if (!e || (N && N.session && N.session())) return;
    var lief = e.fuer === 'lieferant';
    willkommen.appendChild(el('div', { class: 'card pad mitteilung' }, [
      el('p', { class: 'eyebrow', text: 'Du wurdest eingeladen' }),
      el('div', { class: 'n1', text: lief ? 'Willkommen, liebe Lieferanten!' : 'Willkommen bei Netcook!' }),
      el('p', { class: 'subT', style: 'margin:.3rem 0 .7rem', text: lief
        ? 'Köchinnen und Köche finden dich hier direkt und fragen per WhatsApp an, ohne Provision. Die ersten ' + MAX_PARTNER + ' Lieferanten werden Gründungspartner: Profil, Sortiment und Anfragen bleiben für sie dauerhaft kostenlos.'
        : 'Die Community für Köche und Lieferanten im DACH-Raum: Rezepte teilen, Lieferanten finden, Kalkulation und HACCP.' }),
      el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem;margin:0', text: 'Kostenlos anmelden', onclick: function () { if (N) N.zumKonto(); } })
    ]));
  }
  willkommenZeichnen();

  /* ---------- Einladen-Karte (Netzwerk und Einkauf) ---------- */
  function link(art) {
    var s = N && N.session && N.session();
    var id = s ? s.user.id.replace(/-/g, '').slice(0, 12) : '';
    return URL_BASIS + '?fuer=' + art + (id ? '&von=' + id : '');
  }
  function text(art) {
    var p = (N && N.profil && N.profil()) || {};
    var ich = p.betrieb ? ('Ich (' + p.betrieb + ')') : 'Ich';
    if (art === 'lieferant') return 'Hallo! ' + ich + ' bin jetzt auf Netcook, einer Plattform für Köche und Lieferanten im DACH-Raum. Dort finden Köche Lieferanten und fragen direkt per WhatsApp an, ohne Provision. Die ersten ' + MAX_PARTNER + ' Lieferanten werden Gründungspartner und bleiben dauerhaft kostenlos. Schau es dir an: ' + link('lieferant');
    return 'Hallo! ' + ich + ' nutze Netcook: Rezepte teilen, Lieferanten finden, Kalkulation mit Allergenen und HACCP-Listen, kostenlos. ' + link('koch');
  }
  function teilen(art) {
    var t = text(art);
    zaehle(art === 'lieferant' ? 'einladung' : 'einladung');
    if (navigator.share) { navigator.share({ title: 'Einladung zu Netcook', text: t }).catch(function () {}); return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener');
  }
  function karte(ort) {
    var k = el('div', { class: 'card pad einladenKarte' });
    var info = el('p', { class: 'subT', style: 'margin:.3rem 0 .7rem' });
    k.appendChild(el('h2', { class: 'secT', text: ort === 'shop' ? 'Dein Lieferant fehlt?' : 'Netcook wächst mit dir' }));
    k.appendChild(info);
    info.textContent = ort === 'shop'
      ? 'Lade die Lieferanten ein, mit denen du arbeitest. Du schickst die Nachricht selbst, zum Beispiel per WhatsApp.'
      : 'Lade deine Lieferanten und Kolleg:innen ein. Du schickst die Nachricht selbst, zum Beispiel per WhatsApp.';
    var reihe = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap' });
    reihe.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.2rem;margin:0', text: 'Lieferant einladen', onclick: function () { teilen('lieferant'); } }));
    if (ort !== 'shop') reihe.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.2rem;margin:0', text: 'Kolleg:in einladen', onclick: function () { teilen('koch'); } }));
    k.appendChild(reihe);
    var plaetze = el('p', { class: 'subT', style: 'font-size:.82rem;margin:.6rem 0 0' });
    k.appendChild(plaetze);
    k.aktualisieren = function () {
      freiePlaetze().then(function (n) {
        plaetze.textContent = n == null ? '' : (n > 0 ? 'Noch ' + n + ' von ' + MAX_PARTNER + ' Gründungspartner-Plätzen für Lieferanten frei.' : 'Alle Gründungspartner-Plätze sind vergeben.');
      });
    };
    return k;
  }
  var netzKarte = karte('netz'), shopKarte = karte('shop');
  var netz = document.getElementById('v-netz'), shop = document.getElementById('v-shop');
  if (netz) netz.appendChild(netzKarte);
  if (shop) shop.appendChild(shopKarte);

  function sichtbarkeit() {
    var an = !!(N && N.session && N.session());
    netzKarte.hidden = !an; shopKarte.hidden = !an;
    if (an) { netzKarte.aktualisieren(); shopKarte.aktualisieren(); }
    willkommenZeichnen();
  }
  if (N && N.beiAnmeldung) N.beiAnmeldung(sichtbarkeit);
  sichtbarkeit();

  /* ---------- Abzeichen und Admin-Schalter ---------- */
  function abzeichen() { return el('span', { class: 'gpAbzeichen', title: 'Einer der ersten ' + MAX_PARTNER + ' Lieferanten auf Netcook', text: 'Gründungspartner' }); }
  function adminSchalter(profil, nachher) {
    if (!window.NETCOOK_IST_ADMIN || !N) return null;
    var an = !!profil.gruendungspartner;
    return el('button', { class: 'meldeLink', type: 'button', text: an ? 'Gründungspartner entfernen (Admin)' : 'Als Gründungspartner markieren (Admin)', onclick: function (ev) {
      ev.stopPropagation(); ev.currentTarget.disabled = true;
      N.sb.from('profiles').update({ gruendungspartner: !an }).eq('id', profil.id).then(function (r) {
        if (r.error) { say('Ändern fehlgeschlagen'); return; }
        profil.gruendungspartner = !an; say(!an ? 'Als Gründungspartner markiert' : 'Abzeichen entfernt');
        if (nachher) nachher();
        netzKarte.aktualisieren(); shopKarte.aktualisieren();
      });
    } });
  }
  window.NETCOOK_EINLADEN = {
    abzeichen: abzeichen,
    adminSchalter: adminSchalter,
    signupDaten: function () { var e = einladung(); return e ? { eingeladen_von: e.von || null, eingeladen_als: e.fuer || null } : {}; }
  };
})();
