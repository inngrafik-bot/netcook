/* NETCOOK · Online-Netzwerk (Version 1: Login + Koch-Profile über Supabase)
   Wird nach dem Hauptskript in index.html geladen und ersetzt den Köche-Tab
   durch echte Profile. Lieferanten und Nachfragen bleiben vorerst Demo.
   Alle Nutzerdaten werden mit textContent gesetzt, nie per innerHTML. */
(function () {
  'use strict';

  var cfg = window.NETCOOK_CONFIG || {};
  var ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  // Eigene Sperre statt navigator.locks: Auf iOS-Safari läuft die Browser-Sperre manchmal ins Timeout,
  // dann schickt der Client Anfragen ohne Anmeldung (Fehler 401 / permission denied).
  var kette = Promise.resolve();
  function seitenSperre(_name, _timeout, fn) {
    var lauf = kette.then(function () { return fn(); });
    kette = lauf.catch(function () {});
    return lauf;
  }
  var sb = ready ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, lock: seitenSperre }
  }) : null;

  // Abfrage einmal wiederholen, wenn sie ohne gültige Anmeldung ankam
  function ohneAnmeldung(r) { return r && r.error && (r.status === 401 || r.error.code === '42501' || r.error.code === 'PGRST301'); }
  function abfrage(bauen) {
    return bauen().then(function (r) {
      if (!ohneAnmeldung(r)) return r;
      return sb.auth.refreshSession().then(function (x) {
        if (x && x.data && x.data.session) session = x.data.session;
        return bauen();
      }).then(function (r2) {
        if (ohneAnmeldung(r2)) { r2.sitzungAbgelaufen = true; }
        return r2;
      });
    });
  }
  var session = null;
  var AGB_VERSION = '2026-12-05';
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
  if (intro) intro.textContent = 'Köche und Lieferanten im DACH-Raum finden und direkt kontaktieren. Dafür brauchst du ein kostenloses Konto.';

  function renderKonto() {
    clear(acct);
    acct.appendChild(el('h2', { class: 'secT', text: 'Dein Konto' }));

    if (!ready) {
      acct.appendChild(el('p', { class: 'subT', text: 'Das Online-Netzwerk ist noch nicht eingerichtet (js/config.js ist leer).' }));
      return;
    }
    if (!session) {
      if (loginArt === 'passwort') { passwortLogin(); return; }
      acct.appendChild(el('p', { class: 'subT', text: 'Melde dich mit deiner E-Mail an. Du bekommst einen Code per Mail. Danach bleibst du auf diesem Gerät angemeldet – und kannst ein Passwort festlegen, dann geht es künftig ohne Code.' }));
      acct.appendChild(field('E-Mail', 'nkMail', '', { type: 'email', max: 200, ph: 'name@restaurant.at' }));
      var mailFeld = document.getElementById('nkMail'); if (mailFeld) mailFeld.setAttribute('autocomplete', 'username');
      var agb = el('input', { type: 'checkbox', id: 'nkAgb' });
      agb.style.cssText = 'width:24px;height:24px;accent-color:var(--green);flex-shrink:0';
      acct.appendChild(el('label', { for: 'nkAgb', style: 'display:flex;gap:.7rem;align-items:flex-start;font-size:.9rem;margin:.6rem 0;line-height:1.45' }, [agb,
        el('span', {}, ['Ich akzeptiere die ', el('a', { href: 'nutzungsbedingungen.html', text: 'Nutzungsbedingungen' }), ' und habe die ', el('a', { href: 'datenschutz.html', text: 'Datenschutzerklärung' }), ' gelesen.'])]));
      acct.appendChild(el('button', { class: 'action dark', id: 'nkSend', text: 'Code per Mail schicken', onclick: sendLink }));
      acct.appendChild(el('div', { id: 'nkHinweis', 'aria-live': 'polite' }));
      acct.appendChild(el('button', { class: 'linkBtn', style: 'padding:.8rem 0 0', text: 'Ich habe ein Passwort – mit Passwort anmelden', onclick: function () { loginArt = 'passwort'; renderKonto(); } }));
      return;
    }

    var p = myProfile || {};
    if (!editing && (p.name || p.betrieb)) {
      acct.appendChild(el('p', { class: 'subT', text: (p.rolle === 'lieferant' ? (p.betrieb || p.name) : p.name) + ' · ' +
        (p.rolle === 'lieferant' ? 'Lieferant' : 'Koch / Köchin') + ' · ' + (p.sichtbar ? 'im Netzwerk sichtbar' : 'nicht sichtbar') }));
      acct.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.4rem', text: 'Profil bearbeiten', onclick: function () { editing = true; renderKonto(); } }));
      acct.appendChild(passwortKarte());
      return;
    }
    acct.appendChild(passwortKarte());
    acct.appendChild(el('p', { class: 'subT', text: 'Angemeldet als ' + (session.user.email || '') }));
    var rolle = formRolle || p.rolle || 'koch';
    var lief = rolle === 'lieferant';

    // Rolle wählen
    var rg = el('div', { class: 'ntabs', role: 'radiogroup', 'aria-label': 'Ich bin', style: 'grid-template-columns:repeat(2,minmax(0,1fr));margin:.25rem 0 1rem' });
    [['koch', 'Koch / Köchin'], ['lieferant', 'Lieferant']].forEach(function (o) {
      rg.appendChild(el('button', { role: 'radio', 'aria-checked': String(rolle === o[0]), 'aria-selected': String(rolle === o[0]), text: o[1],
        onclick: function () { keepInputs(); formRolle = o[0]; renderKonto(); } }));
    });
    acct.appendChild(el('div', { style: 'font-size:.82rem;font-weight:600;color:var(--soft)', text: 'Ich bin' }));
    acct.appendChild(rg);

    acct.appendChild(field(lief ? 'Ansprechperson' : 'Name', 'nkName', pick('nkName', p.name), { max: 80, ph: 'Vor- und Nachname' }));
    acct.appendChild(field(lief ? 'Firma / Betrieb' : 'Betrieb', 'nkBetrieb', pick('nkBetrieb', p.betrieb), { max: 120, ph: lief ? 'z.B. Gärtnerei Wachau' : 'z.B. Gasthaus zur Post' }));
    if (!lief) acct.appendChild(field('Position', 'nkPos', pick('nkPos', p.position), { max: 80, ph: 'z.B. Sous-Chef' }));
    acct.appendChild(field('Ort', 'nkOrt', pick('nkOrt', p.ort), { max: 80, ph: 'z.B. Graz' }));

    var land = el('select', { id: 'nkLand', style: 'width:100%;min-height:48px;padding:8px 12px;border:1px solid var(--line2);border-radius:10px;background:var(--paper2);font:inherit' });
    [['AT', 'Österreich'], ['DE', 'Deutschland'], ['CH', 'Schweiz']].forEach(function (o) {
      var opt = el('option', { value: o[0], text: o[1] }); land.appendChild(opt);
    });
    land.value = pick('nkLand', p.land || 'AT');
    acct.appendChild(el('div', { style: 'margin-bottom:12px' }, [el('label', { for: 'nkLand', text: 'Land', style: 'display:block;font-weight:800;margin-bottom:6px' }), land]));

    if (lief) {
      acct.appendChild(field('Sortiment (was du lieferst)', 'nkSort', pick('nkSort', p.sortiment), { max: 300, ph: 'z.B. Bio-Gemüse, Kräuter, Microgreens' }));
      acct.appendChild(field('Liefergebiet', 'nkGebiet', pick('nkGebiet', p.liefergebiet), { max: 160, ph: 'z.B. Wien, Niederösterreich' }));
      acct.appendChild(field('Zertifikate (mit Komma trennen)', 'nkCerts', pick('nkCerts', (p.zertifikate || []).join(', ')), { max: 200, ph: 'z.B. Bio, AMA' }));
      acct.appendChild(field('Website', 'nkWeb', pick('nkWeb', p.website), { type: 'url', max: 200, ph: 'https://…' }));
    } else {
      acct.appendChild(field('Küche / Spezialgebiet', 'nkKueche', pick('nkKueche', p.kueche), { max: 120, ph: 'z.B. Fermentation, Wild' }));
    }
    acct.appendChild(field('Stichwörter (mit Komma trennen)', 'nkTags', pick('nkTags', (p.tags || []).join(', ')), { max: 300 }));
    acct.appendChild(field(lief ? 'Über den Betrieb' : 'Über mich', 'nkBio', pick('nkBio', p.bio), { area: true, max: 600 }));
    acct.appendChild(field('WhatsApp-Nummer (freiwillig)', 'nkWa', pick('nkWa', p.whatsapp), { type: 'tel', max: 20, ph: '+43 664 1234567' }));
    acct.appendChild(el('p', { class: 'subT', style: 'font-size:.82rem;margin-top:-6px', text: 'Mit Ländervorwahl. Angemeldete Nutzer können dir damit per WhatsApp schreiben, solange dein Profil sichtbar ist. Lass das Feld leer, wenn du das nicht willst.' }));

    var chk = el('input', { type: 'checkbox', id: 'nkSicht', style: 'width:28px;height:28px;accent-color:var(--green)' });
    chk.checked = pick('nkSicht', !!p.sichtbar);
    acct.appendChild(el('label', { for: 'nkSicht', style: 'display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:1rem;margin:6px 0 4px;padding:12px 14px;border-radius:12px;background:var(--sand)' },
      [el('span', {}, [el('strong', { text: 'Im Netzwerk sichtbar' }), el('span', { style: 'display:block;font-size:.82rem;color:var(--soft)', text: 'Nur für angemeldete Nutzer. E-Mail bleibt privat.' })]), chk]));

    acct.appendChild(el('button', { class: 'action dark', text: 'Profil speichern', onclick: saveProfile }));
    if (p.name || p.betrieb) acct.appendChild(el('button', { class: 'action gold', text: 'Abbrechen', onclick: function () { editing = false; formRolle = null; draft = {}; renderKonto(); } }));
    acct.appendChild(el('button', { class: 'action', text: 'Abmelden', onclick: function () { formRolle = null; draft = {}; editing = false; sb.auth.signOut(); } }));
    acct.appendChild(kontoLoeschenBox());
  }

  function kontoLoeschenBox() {
    var box = el('details', { class: 'kontoWeg', style: 'margin-top:1.4rem' });
    box.appendChild(el('summary', { text: 'Konto löschen', style: 'cursor:pointer;color:#9B3B26;font-weight:600;min-height:44px;display:flex;align-items:center' }));
    box.appendChild(el('p', { class: 'subT', style: 'font-size:.88rem', text: 'Löscht dein Konto sofort und endgültig: Profil, alle Beiträge und Fotos, Produkte, Meldungen, Kalkulationen, HACCP-Aufzeichnungen, Dienstplan und Jobanzeigen. HACCP-Aufzeichnungen vorher exportieren, falls du sie aufbewahren musst. Private Rezepte auf diesem Gerät bleiben auf dem Gerät. Das kann nicht rückgängig gemacht werden.' }));
    var ein = el('input', { id: 'nkWegWort', type: 'text', autocomplete: 'off', placeholder: 'LÖSCHEN eintippen', 'aria-label': 'Zur Bestätigung LÖSCHEN eintippen' });
    ein.style.cssText = 'width:100%;min-height:48px;padding:8px 12px;box-sizing:border-box;border:1px solid #9B3B26;border-radius:10px;background:var(--paper2)';
    var btn = el('button', { class: 'action red', text: 'Konto endgültig löschen', onclick: function () {
      if (ein.value.trim().toUpperCase() !== 'LÖSCHEN') { say('Bitte zur Bestätigung LÖSCHEN eintippen'); return; }
      btn.disabled = true; btn.textContent = 'Wird gelöscht …';
      sb.functions.invoke('konto-loeschen', { body: { bestaetigung: 'LÖSCHEN' } }).then(function (r) {
        if (r.error || !r.data || !r.data.ok) { btn.disabled = false; btn.textContent = 'Konto endgültig löschen'; say('Löschen hat nicht geklappt. Bitte versuch es später noch einmal oder schreib uns.'); return; }
        formRolle = null; draft = {}; editing = false;
        sb.auth.signOut({ scope: 'local' }).then(function () { say('Dein Konto wurde gelöscht.'); }, function () { say('Dein Konto wurde gelöscht.'); });
      });
    } });
    box.appendChild(ein); box.appendChild(btn);
    return box;
  }

  // Eingaben beim Wechsel der Rolle nicht verlieren
  var formRolle = null, draft = {}, editing = false;
  function keepInputs() {
    ['nkName','nkBetrieb','nkPos','nkOrt','nkLand','nkSort','nkGebiet','nkCerts','nkWeb','nkKueche','nkTags','nkBio','nkWa'].forEach(function (id) {
      var e = document.getElementById(id); if (e) draft[id] = e.value;
    });
    var c = document.getElementById('nkSicht'); if (c) draft.nkSicht = c.checked;
  }
  function pick(id, fallback) { return Object.prototype.hasOwnProperty.call(draft, id) ? draft[id] : fallback; }
  function normPhone(v) {
    var t = v.replace(/[\s\-\/()]/g, '');
    if (t.indexOf('00') === 0) t = '+' + t.slice(2);
    return t;
  }

  /* Supabase-Fehler verständlich auf Deutsch */
  function fehlerText(err) {
    var m = (err && (err.message || err.error_description)) || '';
    var code = err && (err.code || err.error_code || err.status);
    var sek = (m.match(/after (\d+) seconds?/) || [])[1];
    if (sek || code === 429 || /rate limit|too many/i.test(m))
      return sek ? 'Bitte warte noch ' + sek + ' Sekunden, bevor du einen neuen Link anforderst.'
                 : 'Es wurden gerade zu viele Links angefordert. Bitte versuch es in ein paar Minuten noch einmal.';
    if (/signups? not allowed|signup.*disabled/i.test(m)) return 'Neue Anmeldungen sind gerade nicht möglich.';
    if (/expired|invalid.*(token|link)|otp_expired|access_denied/i.test(m)) return 'Der Anmelde-Link ist abgelaufen oder wurde schon benutzt. Fordere einfach einen neuen an.';
    if (/email address .*invalid|invalid email|unable to validate email/i.test(m)) return 'Diese E-Mail-Adresse ist ungültig.';
    if (/fetch|network|failed to fetch/i.test(m)) return 'Keine Verbindung. Prüf deine Internetverbindung und versuch es noch einmal.';
    return 'Das hat nicht geklappt. Bitte versuch es gleich noch einmal.';
  }

  var sperreBis = 0;
  function sendLink() {
    var mail = val('nkMail');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { say('Bitte gültige E-Mail eintippen'); return; }
    var rest = Math.ceil((sperreBis - Date.now()) / 1000);
    if (rest > 0) { say('Mail ist unterwegs. Neuer Code in ' + rest + ' Sekunden möglich.'); return; }
    var agbBox = document.getElementById('nkAgb');
    if (agbBox && !agbBox.checked) { say('Bitte zuerst die Nutzungsbedingungen akzeptieren'); agbBox.focus(); return; }
    try { localStorage.setItem('netcook_agb', AGB_VERSION); } catch (e) {}
    var btn = document.getElementById('nkSend');
    if (btn) { btn.disabled = true; btn.textContent = 'Wird gesendet …'; }
    sb.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: location.origin + location.pathname, data: Object.assign({ agb_version: AGB_VERSION, agb_akzeptiert_am: new Date().toISOString() }, window.NETCOOK_EINLADEN ? window.NETCOOK_EINLADEN.signupDaten() : {}) } })
      .then(function (r) {
        if (r.error) {
          say(fehlerText(r.error));
          if (btn) { btn.disabled = false; btn.textContent = 'Code per Mail schicken'; }
          return;
        }
        sperreBis = Date.now() + 60000;
        say('Mail verschickt – Code aus dem Betreff eingeben');
        zeigeGesendet(mail);
      });
  }
  /* ---------- Anmelden mit Passwort (optional, nach dem ersten Code) ---------- */
  var loginArt = (function () { try { return localStorage.getItem('netcook_login') === 'passwort' ? 'passwort' : 'code'; } catch (e) { return 'code'; } })();
  function passwortLogin() {
    acct.appendChild(el('p', { class: 'subT', text: 'Mit E-Mail und Passwort anmelden. Dein iPhone bzw. Browser kann beides für dich speichern.' }));
    var form = el('form', { autocomplete: 'on', onsubmit: function (e) { e.preventDefault(); los(); } });
    var mail = el('input', { type: 'email', id: 'nkPwMail', name: 'email', autocomplete: 'username', placeholder: 'name@restaurant.at', 'aria-label': 'E-Mail', class: 'bFeld', required: 'required' });
    var pw = el('input', { type: 'password', id: 'nkPw', name: 'password', autocomplete: 'current-password', placeholder: 'Passwort', 'aria-label': 'Passwort', class: 'bFeld', required: 'required' });
    mail.style.marginBottom = '.5rem';
    var btn = el('button', { class: 'action dark', type: 'submit', id: 'nkPwOk', text: 'Anmelden' });
    form.appendChild(mail); form.appendChild(pw); form.appendChild(btn);
    acct.appendChild(form);
    acct.appendChild(el('button', { class: 'linkBtn', style: 'padding:.8rem 0 0', text: 'Passwort vergessen oder noch keins? Mit Code per Mail anmelden', onclick: function () { loginArt = 'code'; try { localStorage.setItem('netcook_login', 'code'); } catch (e) {} renderKonto(); } }));
    function los() {
      var m = mail.value.trim().toLowerCase(), p = pw.value;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { say('Bitte eine gültige E-Mail eingeben'); return; }
      if (!p) { say('Bitte das Passwort eingeben'); return; }
      btn.disabled = true; btn.textContent = 'Wird geprüft …';
      sb.auth.signInWithPassword({ email: m, password: p }).then(function (r) {
        btn.disabled = false; btn.textContent = 'Anmelden';
        if (r.error) { say(/invalid/i.test(r.error.message || '') ? 'E-Mail oder Passwort stimmt nicht. Kein Passwort festgelegt? Dann mit Code anmelden.' : fehlerText(r.error)); return; }
        if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('login_passwort');
        say('Du bist angemeldet ✓');
      });
    }
  }
  function passwortKarte() {
    var meta = (session && session.user && session.user.user_metadata) || {};
    var box = el('div', { class: 'pwKarte' });
    var offen = !meta.hat_passwort;
    function formular() {
      var f = el('form', { onsubmit: function (e) { e.preventDefault(); speichern(); } });
      f.appendChild(el('input', { type: 'email', name: 'email', autocomplete: 'username', value: session.user.email || '', readonly: 'readonly', hidden: 'hidden', 'aria-hidden': 'true' }));
      var pw = el('input', { type: 'password', name: 'new-password', autocomplete: 'new-password', minlength: '8', placeholder: 'Neues Passwort (mind. 8 Zeichen)', 'aria-label': 'Neues Passwort', class: 'bFeld' });
      var btn = el('button', { class: 'action dark', type: 'submit', style: 'width:auto;padding:0 1.3rem', text: 'Passwort speichern' });
      f.appendChild(pw); f.appendChild(btn);
      function speichern() {
        var p = pw.value;
        if (p.length < 8) { say('Bitte mindestens 8 Zeichen'); return; }
        if (/^(.)\1+$/.test(p) || /^(12345678|passwort|password)/i.test(p)) { say('Bitte ein weniger leicht zu erratendes Passwort wählen'); return; }
        btn.disabled = true;
        sb.auth.updateUser({ password: p, data: { hat_passwort: true } }).then(function (r) {
          btn.disabled = false;
          if (r.error) { say(/same|different/i.test(r.error.message || '') ? 'Das ist schon dein aktuelles Passwort' : (/weak|short|characters/i.test(r.error.message || '') ? 'Passwort ist zu schwach' : fehlerText(r.error))); return; }
          try { localStorage.setItem('netcook_login', 'passwort'); } catch (e) {}
          if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('passwort_gesetzt');
          say('Passwort gespeichert – künftig geht die Anmeldung ohne Code');
          if (r.data && r.data.user) session.user = r.data.user;
          renderKonto();
        });
      }
      return f;
    }
    if (offen) {
      box.appendChild(el('p', { class: 'subT', style: 'margin:.2rem 0 .5rem' }, [el('strong', { text: 'Schneller anmelden: ' }), 'Leg ein Passwort fest. Dann brauchst du keinen Code mehr, und dein iPhone kann es für dich speichern.']));
      box.appendChild(formular());
    } else {
      var auf = el('button', { class: 'linkBtn', style: 'padding:.4rem 0', text: 'Passwort ändern' });
      auf.addEventListener('click', function () { auf.replaceWith(formular()); });
      box.appendChild(auf);
    }
    return box;
  }

  function zeigeGesendet(mail) {
    var box = document.getElementById('nkHinweis');
    if (!box) return;
    clear(box);
    box.appendChild(el('p', { class: 'subT', style: 'margin:.8rem 0 .6rem;padding:.8rem 1rem;border-radius:10px;background:var(--greenbg);color:var(--ink)' }, [
      el('strong', { text: 'Mail ist unterwegs an ' + mail + '. ' }),
      'Gib den Code aus dem Betreff hier ein – so bleibst du genau in diesem Browser bzw. in der App angemeldet. Die Mail landet manchmal im Spam.'
    ]));
    var code = el('input', { id: 'nkCode', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '10', placeholder: '8-stelliger Code', 'aria-label': 'Anmelde-Code aus der Mail' });
    code.style.cssText = 'width:100%;min-height:52px;padding:8px 14px;box-sizing:border-box;font-size:1.4rem;letter-spacing:.25em;text-align:center;border:1px solid var(--line2);border-radius:10px;background:var(--paper2)';
    var ok = el('button', { class: 'action dark', id: 'nkCodeOk', text: 'Mit Code anmelden', onclick: function () { codePruefen(mail); } });
    code.addEventListener('keydown', function (e) { if (e.key === 'Enter') codePruefen(mail); });
    code.addEventListener('input', function () { var z = code.value.replace(/\D/g, ''); if (z !== code.value) code.value = z; if (z.length === 8) codePruefen(mail); });
    box.appendChild(code); box.appendChild(ok);
    box.appendChild(el('p', { class: 'subT', style: 'font-size:.82rem;margin-top:.5rem', text: 'Alternativ: auf „Jetzt anmelden“ in der Mail tippen. Am iPhone öffnet sich der Link aber oft in einem anderen Browser – dann bist du hier nicht angemeldet.' }));
    setTimeout(function () { try { code.focus(); } catch (e) {} }, 100);
    var btn = document.getElementById('nkSend');
    var tick = setInterval(function () {
      var rest = Math.ceil((sperreBis - Date.now()) / 1000);
      if (!btn || !document.body.contains(btn)) { clearInterval(tick); return; }
      if (rest > 0) { btn.disabled = true; btn.textContent = 'Neuer Code in ' + rest + ' s'; }
      else { btn.disabled = false; btn.textContent = 'Neuen Code schicken'; clearInterval(tick); }
    }, 1000);
  }


  function codePruefen(mail) {
    var feld = document.getElementById('nkCode'), btn = document.getElementById('nkCodeOk');
    var token = (feld && feld.value || '').replace(/\D/g, '');
    if (token.length < 6) { say('Bitte den Code aus der Mail eingeben'); return; }
    if (btn) { if (btn.disabled) return; btn.disabled = true; btn.textContent = 'Wird geprüft …'; }
    sb.auth.verifyOtp({ email: mail, token: token, type: 'email' }).then(function (r) {
      if (r.error) {
        if (btn) { btn.disabled = false; btn.textContent = 'Mit Code anmelden'; }
        say(/expired|invalid|otp/i.test(r.error.message || '') ? 'Der Code stimmt nicht oder ist abgelaufen. Nimm den Code aus der neuesten Mail.' : fehlerText(r.error));
        return;
      }
      say('Du bist angemeldet ✓');
    });
  }

  // Fehler aus dem Link selbst (z.B. abgelaufen) erkennen und erklären
  (function linkFehler() {
    var h = location.hash || '', q = location.search || '';
    var src = h.indexOf('error') >= 0 ? h.slice(1) : (q.indexOf('error') >= 0 ? q.slice(1) : '');
    if (!src) return;
    var p = {}; src.split('&').forEach(function (kv) { var a = kv.split('='); p[decodeURIComponent(a[0])] = decodeURIComponent((a[1] || '').replace(/\+/g, ' ')); });
    if (!p.error && !p.error_code) return;
    setTimeout(function () {
      say(fehlerText({ message: (p.error_code || '') + ' ' + (p.error_description || p.error), code: p.error_code }));
      if (typeof window.go === 'function') window.go('netz');
    }, 400);
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
  })();

  function loadProfile() {
    if (!session) { myProfile = null; renderKonto(); return; }
    sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle().then(function (r) {
      if (r.error) say('Profil konnte nicht geladen werden');
      myProfile = r.data;
      renderKonto();
      melden();
      if (window.NET_TAB === 'k' || window.NET_TAB === 'l') window.netzRender();
    });
  }

  function saveProfile() {
    var rolle = formRolle || (myProfile && myProfile.rolle) || 'koch';
    var lief = rolle === 'lieferant';
    var list = function (id, max) { return val(id).split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, max); };
    var row = {
      id: session.user.id, rolle: rolle,
      name: val('nkName'), betrieb: val('nkBetrieb'), position: lief ? '' : val('nkPos'),
      ort: val('nkOrt'), land: val('nkLand') || 'AT', bio: val('nkBio'),
      kueche: lief ? '' : val('nkKueche'),
      sortiment: lief ? val('nkSort') : '', liefergebiet: lief ? val('nkGebiet') : '',
      zertifikate: lief ? list('nkCerts', 10) : [], website: lief ? val('nkWeb') : '',
      whatsapp: normPhone(val('nkWa')),
      tags: list('nkTags', 12),
      sichtbar: document.getElementById('nkSicht').checked
    };
    if (row.sichtbar && !(lief ? row.betrieb : row.name)) { say(lief ? 'Für ein sichtbares Profil brauchst du den Firmennamen' : 'Für ein sichtbares Profil brauchst du einen Namen'); return; }
    if (row.whatsapp && !/^\+[1-9][0-9]{7,14}$/.test(row.whatsapp)) { say('WhatsApp-Nummer bitte mit Ländervorwahl, z.B. +43 664 1234567'); return; }
    if (row.website && !/^https:\/\/\S+$/.test(row.website)) { say('Website bitte mit https:// angeben'); return; }
    sb.from('profiles').upsert(row).select().single().then(function (r) {
      if (r.error) { say('Speichern fehlgeschlagen. ' + fehlerText(r.error)); return; }
      myProfile = r.data; formRolle = null; draft = {}; editing = false; renderKonto(); say('Profil gespeichert ✓'); melden();
      if (window.NET_TAB === 'k' || window.NET_TAB === 'l') window.netzRender();
    });
  }

  /* ---------- Köche- und Lieferanten-Liste aus der Datenbank ---------- */
  var LAND = { AT: 'Österreich', DE: 'Deutschland', CH: 'Schweiz' };
  function waLink(nr, name) {
    var text = 'Hallo ' + (name || '') + ', ich habe dich auf Netcook gefunden.';
    return 'https://wa.me/' + nr.replace(/^\+/, '') + '?text=' + encodeURIComponent(text);
  }
  function renderList(body, rolle) {
    clear(body);
    var lief = rolle === 'lieferant';
    var card = el('div', { class: 'card pad' });
    body.appendChild(card);
    if (!ready) { card.appendChild(el('p', { class: 'subT', text: 'Online-Netzwerk noch nicht eingerichtet.' })); return; }
    if (!session) { card.appendChild(el('p', { class: 'subT', text: lief ? 'Melde dich oben an, um Lieferanten zu sehen.' : 'Melde dich oben an, um andere Köche zu sehen.' })); return; }
    card.appendChild(el('p', { class: 'subT', text: lief ? 'Lade Lieferanten …' : 'Lade Köche …' }));

    abfrage(function () {
      return sb.from('profiles').select('id,rolle,name,betrieb,position,ort,land,kueche,sortiment,liefergebiet,zertifikate,website,whatsapp,tags,bio,gruendungspartner')
        .eq('sichtbar', true).eq('rolle', rolle).order('updated_at', { ascending: false }).limit(100);
    }).then(function (r) {
        clear(card);
        if (r.error) { card.appendChild(fehlerBox(r)); return; }
        if (!r.data || !r.data.length) { card.appendChild(el('p', { class: 'subT', text: lief ? 'Noch keine Lieferanten im Netzwerk.' : 'Noch keine sichtbaren Profile. Mach dein eigenes sichtbar!' })); return; }
        r.data.forEach(function (k) {
          var title = lief ? (k.betrieb || k.name || 'Ohne Namen') : (k.name || 'Ohne Namen');
          var ortLand = [k.ort, LAND[k.land]].filter(Boolean).join(', ');
          var line2 = lief ? [k.name ? 'Kontakt: ' + k.name : '', ortLand].filter(Boolean).join(' · ')
                           : [k.position, k.betrieb, ortLand].filter(Boolean).join(' · ');
          var chips = (lief ? (k.zertifikate || []) : []).concat(k.tags || []);
          var acts = [];
          if (k.id !== session.user.id && window.NETCOOK_CHAT) acts.push(window.NETCOOK_CHAT.knopf(k.id, 'Nachricht schreiben'));
          if (k.whatsapp && k.id !== session.user.id) acts.push(el('a', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', href: waLink(k.whatsapp, title), target: '_blank', rel: 'noopener', text: 'WhatsApp' }));
          if (lief && /^https:\/\//.test(k.website || '')) acts.push(el('a', { class: 'nzBtn', href: k.website, target: '_blank', rel: 'noopener nofollow', text: 'Website' }));
          card.appendChild(el('div', { class: 'nz' }, [
            el('div', { class: 'n1' }, [title, ' ', k.id === session.user.id ? el('span', { class: 'tg', text: 'Du' }) : null, lief && k.gruendungspartner && window.NETCOOK_EINLADEN ? window.NETCOOK_EINLADEN.abzeichen() : null]),
            line2 ? el('div', { class: 'n2', text: line2 }) : null,
            lief && k.sortiment ? el('div', { class: 'n2', text: 'Sortiment: ' + k.sortiment }) : null,
            lief && k.liefergebiet ? el('div', { class: 'n2', text: 'Liefert nach: ' + k.liefergebiet }) : null,
            !lief && k.kueche ? el('div', { class: 'n2', text: k.kueche }) : null,
            k.bio ? el('div', { class: 'n2', text: k.bio }) : null,
            chips.length ? el('div', { class: 'tags' }, chips.map(function (t) { return el('span', { class: 'tg', text: t }); })) : null,
            acts.length ? el('div', { class: 'nzActs' }, acts) : null,
            lief ? el('div', { class: 'n2', style: 'font-size:.8rem', text: 'Preise und Lieferzeiten auf Anfrage.' }) : null,
            k.id !== session.user.id && window.NETCOOK_MELDEN ? window.NETCOOK_MELDEN.knopf('profil', k.id) : null,
            lief && window.NETCOOK_EINLADEN ? window.NETCOOK_EINLADEN.adminSchalter(k, function () { renderList(body, rolle); }) : null
          ]));
        });
      });
  }

  /* ---------- in die bestehende Netzwerk-Logik einhängen ---------- */
  var KEY = { koche: 'k', lieferanten: 'l' };
  window.netzTab = function (t) {
    window.NET_TAB = KEY[t] || t;
    document.querySelectorAll('.ntabs [data-nt]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-nt') === t)); });
    window.netzRender();
  };
  window.netzRender = function () {
    var body = document.getElementById('netzBody');
    if (!body) return;
    if (window.NET_TAB === 'k') { renderList(body, 'koch'); return; }
    renderList(body, 'lieferant');
  };

  /* ---------- Start ---------- */
  // Gemeinsamer Zugang für weitere Module (z.B. js/beitraege.js)
  function fehlerBox(r) {
    var abgelaufen = r && r.sitzungAbgelaufen;
    return el('div', {}, [
      el('p', { class: 'subT', text: abgelaufen ? 'Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.' : 'Laden hat nicht geklappt. Prüf deine Verbindung und versuch es noch einmal.' }),
      el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: abgelaufen ? 'Neu anmelden' : 'Nochmal laden',
        onclick: function () { if (abgelaufen) { sb.auth.signOut(); acct.scrollIntoView({ behavior: 'smooth' }); } else window.netzRender(); } })
    ]);
  }
  var hoerer = [], sitzungGeprueft = false;
  window.NETCOOK = {
    sb: sb,
    session: function () { return session; },
    profil: function () { return myProfile; },
    abfrage: abfrage,
    fehlerBox: fehlerBox,
    agbVersion: AGB_VERSION,
    beiAnmeldung: function (fn) { hoerer.push(fn); if (session || sitzungGeprueft) setTimeout(function () { fn(session); }, 0); },
    zumKonto: function () { if (typeof window.go === 'function') window.go('netz'); acct.scrollIntoView({ behavior: 'smooth' }); }
  };
  function melden() { hoerer.forEach(function (fn) { try { fn(session); } catch (e) {} }); }

  // Anmelde-Link auf netcook.de selbst (?token_hash=…&type=email): direkt hier bestätigen.
  // So zeigt die Mail nur Links auf netcook.de (besser gegen Spam-Filter), und Mail-Scanner
  // können den Link nicht "verbrauchen", weil erst die Seite ihn einlöst.
  function linkEinloesen() {
    var q = new URLSearchParams(location.search);
    var th = q.get('token_hash'), typ = q.get('type');
    if (!th || !ready) return Promise.resolve();
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    return sb.auth.verifyOtp({ token_hash: th, type: typ || 'email' }).then(function (r) {
      if (r.error) { setTimeout(function () { say(fehlerText(r.error)); if (typeof window.go === 'function') window.go('netz'); }, 300); }
      else { setTimeout(function () { say('Du bist angemeldet ✓'); if (typeof window.go === 'function') window.go('netz'); }, 300); }
    });
  }

  if (ready) {
    linkEinloesen().then(function () { return sb.auth.getSession(); }).then(function (r) { session = r.data.session; sitzungGeprueft = true; loadProfile(); melden(); });
    sb.auth.onAuthStateChange(function (_e, s) { session = s; loadProfile(); melden(); });
  }
  renderKonto();
  window.netzRender();
})();
