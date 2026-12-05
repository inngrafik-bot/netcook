/* NETCOOK · Mein Dienstplan
   Eigene Dienste pro Woche (Beginn, Ende, Pause, frei/Urlaub/Schule), Wochenstunden,
   Fotos des ausgehängten Plans (privat). Gespeichert im eigenen Konto. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('dienstRoot');
  if (!root) return;

  var TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  var ARTEN = { dienst: 'Dienst', frei: 'Frei', urlaub: 'Urlaub', schule: 'Berufsschule', sonstiges: 'Sonstiges' };
  var BUCKET = 'dienstplaene';
  var montag = wochenstart(new Date()), dienste = {}, fotos = [], offenerTag = null;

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
  function angemeldet() { return N && N.session && N.session(); }
  function wochenstart(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); var t = (x.getDay() + 6) % 7; x.setDate(x.getDate() - t); return x; }
  function plus(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function kurz(d) { return d.toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' }); }
  function hm(t) { return t ? t.slice(0, 5) : ''; }
  function minuten(t) { var p = (t || '').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function stunden(d) {
    if (!d || d.art !== 'dienst' || !d.beginn || !d.ende) return 0;
    var m = minuten(d.ende) - minuten(d.beginn); if (m <= 0) m += 24 * 60; // Nachtdienst über Mitternacht
    return Math.max(0, m - (d.pause_min || 0)) / 60;
  }
  function stdText(h) { return h.toLocaleString('de-AT', { maximumFractionDigits: 2 }) + ' Std.'; }
  function kw(d) { var x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var t = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - t); var j = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x - j) / 864e5 + 1) / 7); }

  /* ---------- Laden ---------- */
  function laden() {
    if (!angemeldet()) { zeichnen(); heuteAnzeigen(); return; }
    var von = iso(montag), bis = iso(plus(montag, 6));
    try { N.abfrage(function () { return N.sb.from('dienste').select('*').gte('datum', von).lte('datum', bis); }).then(function (r) {
      if (r.error) { say('Dienstplan konnte nicht geladen werden'); return; }
      dienste = {}; (r.data || []).forEach(function (d) { dienste[d.datum] = d; });
      zeichnen(); heuteAnzeigen();
    }); } catch (e) { return; }
    var ansicht = document.getElementById('v-week');
    if (ansicht && ansicht.classList.contains('on')) fotosLaden();
  }
  function fotosLaden() {
    var uid = N.session().user.id, praefix = iso(montag) + '_';
    if (!N.sb.storage || typeof N.sb.storage.from(BUCKET).list !== 'function') return;
    N.sb.storage.from(BUCKET).list(uid, { limit: 100, search: praefix }).then(function (r) {
      var liste = ((r && r.data) || []).filter(function (f) { return f.name.indexOf(praefix) === 0; });
      if (!liste.length) { fotos = []; fotosZeichnen(); return; }
      var pfade = liste.map(function (f) { return uid + '/' + f.name; });
      N.sb.storage.from(BUCKET).createSignedUrls(pfade, 3600).then(function (s) {
        fotos = ((s && s.data) || []).filter(function (x) { return x.signedUrl; }).map(function (x) { return { pfad: x.path, url: x.signedUrl }; });
        fotosZeichnen();
      });
    });
  }

  /* ---------- Startseite: heutiger Dienst ---------- */
  function heuteAnzeigen() {
    var tp = document.getElementById('todayPlan'); if (!tp) return;
    if (!angemeldet()) { tp.textContent = 'Deine Dienste der Woche'; return; }
    var h = iso(new Date());
    if (iso(montag) !== iso(wochenstart(new Date()))) return;
    var d = dienste[h];
    tp.textContent = !d ? 'Heute nichts eingetragen' : d.art === 'dienst' ? 'Heute: ' + hm(d.beginn) + '–' + hm(d.ende) : 'Heute: ' + ARTEN[d.art];
  }

  /* ---------- Ansicht ---------- */
  var fotoBox = el('div', {});
  function zeichnen() {
    clear(root);
    var kopf = el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'Mein Dienstplan' }),
      el('p', { class: 'subT', text: 'Trag deine Dienste ein oder fotografiere den ausgehängten Plan. Nur du siehst ihn.' })
    ]);
    root.appendChild(kopf);
    if (!angemeldet()) {
      kopf.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Anmelden', onclick: function () { N && N.zumKonto(); } }));
      return;
    }
    var sonntag = plus(montag, 6);
    kopf.appendChild(el('div', { class: 'dienstNav' }, [
      el('button', { class: 'kalkX', 'aria-label': 'Vorige Woche', text: '‹', onclick: function () { montag = plus(montag, -7); offenerTag = null; laden(); } }),
      el('div', { class: 'dienstWoche' }, [el('b', { text: 'KW ' + kw(montag) }), el('span', { text: kurz(montag) + ' – ' + kurz(sonntag) + sonntag.getFullYear() })]),
      el('button', { class: 'kalkX', 'aria-label': 'Nächste Woche', text: '›', onclick: function () { montag = plus(montag, 7); offenerTag = null; laden(); } })
    ]));
    if (iso(montag) !== iso(wochenstart(new Date()))) kopf.appendChild(el('button', { class: 'linkBtn', style: 'padding-bottom:0', text: 'Zur aktuellen Woche', onclick: function () { montag = wochenstart(new Date()); laden(); } }));

    var liste = el('div', { class: 'card pad' }); root.appendChild(liste);
    var summe = 0, heute = iso(new Date());
    TAGE.forEach(function (name, i) {
      var tag = plus(montag, i), key = iso(tag), d = dienste[key];
      summe += stunden(d);
      var info = !d ? 'nichts eingetragen' : d.art === 'dienst'
        ? hm(d.beginn) + '–' + hm(d.ende) + (d.pause_min ? ' · ' + d.pause_min + ' min Pause' : '') + ' · ' + stdText(stunden(d))
        : ARTEN[d.art];
      var zeile = el('button', { class: 'dienstTag' + (key === heute ? ' heute' : '') + (d && d.art !== 'dienst' ? ' frei' : ''), 'aria-expanded': String(offenerTag === key), onclick: function () { offenerTag = offenerTag === key ? null : key; zeichnen(); } }, [
        el('span', { class: 'dt1' }, [el('b', { text: name.slice(0, 2) }), el('span', { text: kurz(tag) })]),
        el('span', { class: 'dt2', text: info + (d && d.notiz ? ' · ' + d.notiz : '') })
      ]);
      liste.appendChild(zeile);
      if (offenerTag === key) liste.appendChild(editor(key, d));
    });
    liste.appendChild(el('div', { class: 'dienstSumme' }, [el('span', { text: 'Diese Woche' }), el('b', { text: stdText(summe) })]));
    var aktionen = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem' }); liste.appendChild(aktionen);
    aktionen.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem;margin:0', text: 'Vorwoche übernehmen', onclick: vorwoche }));
    aktionen.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem;margin:0', text: 'Teilen', onclick: teilen }));

    var fb = el('div', { class: 'card pad' }); root.appendChild(fb);
    fb.appendChild(el('h2', { class: 'secT', text: 'Foto vom Dienstplan' }));
    fb.appendChild(fotoBox);
    var inp = el('input', { type: 'file', accept: 'image/*', id: 'dienstFoto', style: 'display:none' });
    inp.addEventListener('change', function () { if (inp.files && inp.files[0]) hochladen(inp.files[0]); inp.value = ''; });
    fb.appendChild(inp);
    fb.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.2rem', text: 'Foto aufnehmen oder wählen', onclick: function () { inp.click(); } }));
    fb.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem', text: 'Bis zu 3 Fotos pro Woche. Privat gespeichert, nur für dich sichtbar.' }));
    fotosZeichnen();
  }

  function editor(key, d) {
    d = d || { art: 'dienst', beginn: '', ende: '', pause_min: 30, notiz: '' };
    var box = el('div', { class: 'dienstEditor' });
    var art = el('select', { 'aria-label': 'Art' });
    Object.keys(ARTEN).forEach(function (k) { var o = el('option', { value: k, text: ARTEN[k] }); if (d.art === k) o.selected = true; art.appendChild(o); });
    var b = el('input', { type: 'time', value: hm(d.beginn) || '', 'aria-label': 'Beginn', step: '300' });
    var e = el('input', { type: 'time', value: hm(d.ende) || '', 'aria-label': 'Ende', step: '300' });
    var p = el('input', { type: 'text', inputmode: 'numeric', value: String(d.pause_min || 0), 'aria-label': 'Pause in Minuten', style: 'width:4.5rem' });
    var n = el('input', { type: 'text', value: d.notiz || '', placeholder: 'Notiz, z. B. Posten, Bankett', 'aria-label': 'Notiz', maxlength: '200', style: 'width:100%' });
    var zeiten = el('div', { class: 'dienstZeiten' }, [
      el('label', { class: 'kalkMini' }, [el('span', { text: 'Beginn' }), b]),
      el('label', { class: 'kalkMini' }, [el('span', { text: 'Ende' }), e]),
      el('label', { class: 'kalkMini' }, [el('span', { text: 'Pause min' }), p])
    ]);
    function sichtbar() { zeiten.hidden = art.value !== 'dienst'; }
    art.addEventListener('change', sichtbar); sichtbar();
    box.appendChild(el('label', { class: 'kalkMini', style: 'margin-bottom:.4rem' }, [el('span', { text: 'Art' }), art]));
    box.appendChild(zeiten); box.appendChild(n);
    var reihe = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.5rem' }); box.appendChild(reihe);
    var sp = el('button', { class: 'action dark', style: 'width:auto;padding:0 1.2rem;margin:0', text: 'Speichern', onclick: function () {
      var row = { datum: key, art: art.value, notiz: n.value.trim() || null, pause_min: 0, beginn: null, ende: null, updated_at: new Date().toISOString() };
      if (row.art === 'dienst') {
        if (!b.value || !e.value) { say('Bitte Beginn und Ende eintragen'); return; }
        row.beginn = b.value; row.ende = e.value; row.pause_min = Math.min(600, Math.max(0, parseInt(p.value, 10) || 0));
      }
      sp.disabled = true;
      N.abfrage(function () { return N.sb.from('dienste').upsert(row, { onConflict: 'nutzer,datum' }).select().single(); }).then(function (r) {
        sp.disabled = false;
        if (r.error) { say('Speichern fehlgeschlagen'); return; }
        dienste[key] = r.data; offenerTag = naechsterTag(key); zeichnen(); heuteAnzeigen(); say('Gespeichert');
      });
    } });
    reihe.appendChild(sp);
    if (dienste[key]) reihe.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem;margin:0', text: 'Eintrag löschen', onclick: function () {
      N.abfrage(function () { return N.sb.from('dienste').delete().eq('id', dienste[key].id); }).then(function (r) {
        if (r.error) { say('Löschen fehlgeschlagen'); return; }
        delete dienste[key]; offenerTag = null; zeichnen(); heuteAnzeigen();
      });
    } }));
    return box;
  }
  function naechsterTag(key) { var i = TAGE.findIndex(function (_, j) { return iso(plus(montag, j)) === key; }); return i >= 0 && i < 6 && !dienste[iso(plus(montag, i + 1))] ? iso(plus(montag, i + 1)) : null; }

  function vorwoche() {
    var vm = plus(montag, -7);
    N.abfrage(function () { return N.sb.from('dienste').select('*').gte('datum', iso(vm)).lte('datum', iso(plus(vm, 6))); }).then(function (r) {
      if (r.error) { say('Vorwoche konnte nicht geladen werden'); return; }
      var neu = (r.data || []).map(function (d) {
        var tag = iso(plus(new Date(d.datum + 'T12:00:00'), 7));
        return { datum: tag, art: d.art, beginn: d.beginn, ende: d.ende, pause_min: d.pause_min, notiz: d.notiz, updated_at: new Date().toISOString() };
      }).filter(function (d) { return !dienste[d.datum]; });
      if (!neu.length) { say(r.data && r.data.length ? 'Alle Tage dieser Woche sind schon eingetragen' : 'In der Vorwoche ist nichts eingetragen'); return; }
      N.abfrage(function () { return N.sb.from('dienste').insert(neu).select(); }).then(function (r2) {
        if (r2.error) { say('Übernehmen fehlgeschlagen'); return; }
        (r2.data || []).forEach(function (d) { dienste[d.datum] = d; }); zeichnen(); heuteAnzeigen();
        say(neu.length + ' Tage übernommen – bitte prüfen');
      });
    });
  }

  function teilen() {
    var t = 'Dienstplan KW ' + kw(montag) + '\n' + TAGE.map(function (name, i) {
      var key = iso(plus(montag, i)), d = dienste[key];
      return name.slice(0, 2) + ' ' + kurz(plus(montag, i)) + ': ' + (!d ? '–' : d.art === 'dienst' ? hm(d.beginn) + '–' + hm(d.ende) : ARTEN[d.art]);
    }).join('\n');
    if (navigator.share) navigator.share({ title: 'Dienstplan', text: t }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { say('Kopiert'); }, function () { say('Kopieren nicht möglich'); });
  }

  /* ---------- Fotos ---------- */
  function fotosZeichnen() {
    clear(fotoBox);
    if (!fotos.length) { fotoBox.appendChild(el('p', { class: 'subT', text: 'Für diese Woche noch kein Foto.' })); return; }
    var g = el('div', { class: 'dienstFotos' }); fotoBox.appendChild(g);
    fotos.forEach(function (f) {
      g.appendChild(el('div', { class: 'dienstFoto' }, [
        el('a', { href: f.url, target: '_blank', rel: 'noopener', 'aria-label': 'Foto groß öffnen' }, [el('img', { src: f.url, alt: 'Foto vom Dienstplan', loading: 'lazy' })]),
        el('button', { class: 'kalkX', 'aria-label': 'Foto löschen', text: '×', onclick: function (ev) {
          var btn = ev.currentTarget; if (btn.dataset.sicher !== '1') { btn.dataset.sicher = '1'; btn.textContent = '?'; say('Nochmal tippen zum Löschen'); return; }
          N.sb.storage.from(BUCKET).remove([f.pfad]).then(function (r) { if (r.error) { say('Löschen fehlgeschlagen'); return; } fotosLaden(); });
        } })
      ]));
    });
  }
  function verkleinern(datei) {
    return new Promise(function (ok, nein) {
      var img = new Image(), url = URL.createObjectURL(datei);
      img.onload = function () {
        var max = 2000, s = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : nein(new Error('bild')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); nein(new Error('bild')); };
      img.src = url;
    });
  }
  function hochladen(datei) {
    if (!/^image\//.test(datei.type)) { say('Bitte ein Foto wählen'); return; }
    if (fotos.length >= 3) { say('Maximal 3 Fotos pro Woche – lösch zuerst eins'); return; }
    say('Foto wird hochgeladen …');
    var zufall = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    var pfad = N.session().user.id + '/' + iso(montag) + '_' + zufall + '.jpg';
    verkleinern(datei).then(function (blob) {
      return N.sb.storage.from(BUCKET).upload(pfad, blob, { contentType: 'image/jpeg', upsert: false });
    }).then(function (r) {
      if (r.error) throw r.error; say('Foto gespeichert'); fotosLaden();
    }).catch(function () { say('Hochladen fehlgeschlagen'); });
  }

  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'week') { offenerTag = null; laden(); } });
  if (N && N.beiAnmeldung) N.beiAnmeldung(function () { laden(); });
  zeichnen(); heuteAnzeigen();
})();
