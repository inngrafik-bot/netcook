/* NETCOOK · Online-Netzwerk (Version 1: Login + Koch-Profile über Supabase)
   Wird nach dem Hauptskript in index.html geladen und ersetzt den Köche-Tab
   durch echte Profile. Lieferanten und Nachfragen bleiben vorerst Demo.
   Alle Nutzerdaten werden mit textContent gesetzt, nie per innerHTML. */
(function () {
  'use strict';

  var cfg = window.NETCOOK_CONFIG || {};
  var ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  var sb = ready ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  var session = null;
  var myProfile = null;

  /* ---------- kleine DOM-Helfer ---------- */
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
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function say(m) { if (typeof window.toast === 'function') window.toast(m); }
  function field(label, id, value, opts) {
    opts = opts || {};
    var input = opts.area
      ? el('textarea', { id: id, class: 'notes', maxlength: opts.max || 600 })
      : el('input', { id: id, type: opts.type || 'text', maxlength: opts.max || 120, placeholder: opts.ph || '' });
    input.value = value || '';
    input.style.cssText = opts.area ? 'min-height:110px' :
      'width:100%;min-height:48px;padding:8px 12px;box-sizing:border-box';
    return el('div', { style: 'margin-bottom:12px' }, [
      el('label', { for: id, text: label, style: 'display:block;font-weight:800;margin-bottom:6px' }), input
    ]);
  }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }

  /* ---------- Konto-Karte ---------- */
  var acct = el('div', { class: 'card pad', id: 'netzKonto' });
  var section = document.getElementById('v-netz');
  if (section && section.children[1]) section.insertBefore(acct, section.children[1]);
  var intro = section ? section.querySelector('.subT') : null;
  if (intro) intro.textContent = 'Profiköche finden und sich vernetzen. Für das Netzwerk brauchst du ein kostenloses Konto.';

  function renderKonto() {
    clear(acct);
    acct.appendChild(el('h2', { class: 'secT', text: 'Dein Konto' }));

    if (!ready) {
      acct.appendChild(el('p', { class: 'subT', text: 'Das Online-Netzwerk ist noch nicht eingerichtet (js/config.js ist leer).' }));
      return;
    }
    if (!session) {
      acct.appendChild(el('p', { class: 'subT', text: 'Melde dich mit deiner E-Mail an. Du bekommst einen Link, ein Passwort brauchst du nicht.' }));
      acct.appendChild(field('E-Mail', 'nkMail', '', { type: 'email', max: 200, ph: 'name@restaurant.at' }));
      acct.appendChild(el('button', { class: 'action dark', text: 'Anmelde-Link schicken', onclick: sendLink }));
      return;
    }

    acct.appendChild(el('p', { class: 'subT', text: 'Angemeldet als ' + (session.user.email || '') }));
    var p = myProfile || {};
    acct.appendChild(field('Name', 'nkName', p.name, { max: 80, ph: 'Vor- und Nachname' }));
    acct.appendChild(field('Betrieb', 'nkBetrieb', p.betrieb, { max: 120, ph: 'z.B. Gasthaus zur Post' }));
    acct.appendChild(field('Position', 'nkPos', p.position, { max: 80, ph: 'z.B. Sous-Chef' }));
    acct.appendChild(field('Ort', 'nkOrt', p.ort, { max: 80, ph: 'z.B. Graz' }));
    acct.appendChild(field('Küche / Spezialgebiet', 'nkKueche', p.kueche, { max: 120, ph: 'z.B. Fermentation, Wild' }));
    acct.appendChild(field('Stichwörter (mit Komma trennen)', 'nkTags', (p.tags || []).join(', '), { max: 300 }));
    acct.appendChild(field('Über mich', 'nkBio', p.bio, { area: true, max: 600 }));

    var chk = el('input', { type: 'checkbox', id: 'nkSicht', style: 'width:28px;height:28px' });
    chk.checked = !!p.sichtbar;
    acct.appendChild(el('label', { for: 'nkSicht', style: 'display:flex;gap:12px;align-items:center;font-size:19px;margin:6px 0 4px' },
      [chk, 'Profil im Netzwerk sichtbar machen']));
    acct.appendChild(el('p', { class: 'subT', style: 'font-size:16px', text: 'Sichtbar nur für angemeldete Nutzer. Deine E-Mail wird nie angezeigt.' }));

    acct.appendChild(el('button', { class: 'action dark', text: 'Profil speichern', onclick: saveProfile }));
    acct.appendChild(el('button', { class: 'action', text: 'Abmelden', onclick: function () { sb.auth.signOut(); } }));
  }

  function sendLink() {
    var mail = val('nkMail');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { say('Bitte gültige E-Mail eintippen'); return; }
    sb.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: location.origin + location.pathname } })
      .then(function (r) { say(r.error ? 'Fehler: ' + r.error.message : 'Link verschickt – schau in dein Postfach'); });
  }

  function loadProfile() {
    if (!session) { myProfile = null; renderKonto(); return; }
    sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(function (r) {
      if (r.error) say('Profil konnte nicht geladen werden');
      myProfile = r.data;
      renderKonto();
      if (window.NET_TAB === 'k') window.netzRender();
    });
  }

  function saveProfile() {
    var row = {
      id: session.user.id,
      name: val('nkName'), betrieb: val('nkBetrieb'), position: val('nkPos'),
      ort: val('nkOrt'), kueche: val('nkKueche'), bio: val('nkBio'),
      tags: val('nkTags').split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 12),
      sichtbar: document.getElementById('nkSicht').checked
    };
    if (row.sichtbar && !row.name) { say('Für ein sichtbares Profil brauchst du einen Namen'); return; }
    sb.from('profiles').upsert(row).select().single().then(function (r) {
      if (r.error) { say('Speichern fehlgeschlagen: ' + r.error.message); return; }
      myProfile = r.data; say('Profil gespeichert ✓');
      if (window.NET_TAB === 'k') window.netzRender();
    });
  }

  /* ---------- Köche-Liste aus der Datenbank ---------- */
  function renderKoche(body) {
    clear(body);
    var card = el('div', { class: 'card pad' });
    body.appendChild(card);
    if (!ready) { card.appendChild(el('p', { class: 'subT', text: 'Online-Netzwerk noch nicht eingerichtet.' })); return; }
    if (!session) { card.appendChild(el('p', { class: 'subT', text: 'Melde dich oben an, um andere Köche zu sehen.' })); return; }
    card.appendChild(el('p', { class: 'subT', text: 'Lade Köche …' }));

    sb.from('profiles').select('id,name,betrieb,position,ort,kueche,tags,bio')
      .eq('sichtbar', true).order('updated_at', { ascending: false }).limit(100)
      .then(function (r) {
        clear(card);
        if (r.error) { card.appendChild(el('p', { class: 'subT', text: 'Fehler beim Laden.' })); return; }
        if (!r.data.length) { card.appendChild(el('p', { class: 'subT', text: 'Noch keine sichtbaren Profile. Mach dein eigenes sichtbar!' })); return; }
        r.data.forEach(function (k) {
          var line2 = [k.position, k.betrieb, k.ort].filter(Boolean).join(' · ');
          card.appendChild(el('div', { class: 'nz' }, [
            el('div', { class: 'n1' }, [k.name || 'Ohne Namen', ' ', k.id === session.user.id ? el('span', { class: 'tg', text: 'Du' }) : null]),
            line2 ? el('div', { class: 'n2', text: line2 }) : null,
            k.kueche ? el('div', { class: 'n2', text: k.kueche }) : null,
            k.bio ? el('div', { class: 'n2', text: k.bio }) : null,
            el('div', { class: 'tags' }, (k.tags || []).map(function (t) { return el('span', { class: 'tg', text: t }); }))
          ]));
        });
      });
  }

  function demoBanner(body) {
    body.insertBefore(el('div', { class: 'card pad', style: 'background:var(--amberbg);border:0;border-radius:10px;padding:12px 14px;margin-top:8px;font-size:.9rem' }, [
      el('strong', { text: 'Vorschau: ' }),
      'Dieser Bereich enthält Beispieldaten und ist noch nicht online. Anfragen werden nicht verschickt.'
    ]), body.firstChild);
  }

  /* ---------- in die bestehende Netzwerk-Logik einhängen ---------- */
  var KEY = { koche: 'k', lieferanten: 'l', fragen: 'q' };
  var origRender = window.netzRender;
  window.netzTab = function (t) {
    window.NET_TAB = KEY[t] || t;
    document.querySelectorAll('.ntabs [data-nt]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-nt') === t)); });
    window.netzRender();
  };
  window.netzRender = function () {
    var body = document.getElementById('netzBody');
    if (!body) return;
    var add = document.querySelector('#v-netz [onclick="netzAdd()"]');
    if (add) add.closest('.card').style.display = window.NET_TAB === 'k' ? 'none' : '';
    if (window.NET_TAB === 'k') { renderKoche(body); return; }
    origRender();
    demoBanner(body);
  };
  // "Neuer Eintrag" ist im Köche-Tab durch das eigene Profil ersetzt
  var origAdd = window.netzAdd;
  window.netzAdd = function () {
    if (window.NET_TAB === 'k') { acct.scrollIntoView({ behavior: 'smooth' }); say('Trag dich oben mit deinem Profil ein'); return; }
    origAdd();
  };

  /* ---------- Start ---------- */
  if (ready) {
    sb.auth.getSession().then(function (r) { session = r.data.session; loadProfile(); });
    sb.auth.onAuthStateChange(function (_e, s) { session = s; loadProfile(); });
  }
  renderKonto();
  window.netzRender();
})();
