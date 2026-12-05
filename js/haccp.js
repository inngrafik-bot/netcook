/* NETCOOK · HACCP-Aufzeichnungen
   Temperaturen, Wareneingang, Reinigung – mit Kürzel und Zeitstempel, Export als CSV oder Ausdruck.
   Einträge können nicht geändert werden, Löschen nur innerhalb von 12 Stunden (prüft die Datenbank). */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('haccpRoot');
  if (!root) return;

  var STANDARD = [
    { name: 'Kühlschrank 1', min_c: null, max_c: 4 },
    { name: 'Tiefkühler', min_c: null, max_c: -18 },
    { name: 'Warmhalten / Ausgabe', min_c: 65, max_c: null }
  ];
  var TABS = [['temp', 'Temperaturen'], ['eingang', 'Wareneingang'], ['reinigung', 'Reinigung'], ['verlauf', 'Verlauf & Export']];
  var tab = 'temp', punkte = [], heute = [], geladen = false;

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
  function zahl(s) { var n = parseFloat(String(s == null ? '' : s).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; }
  function grad(n) { return n == null ? '' : Number(n).toLocaleString('de-AT', { maximumFractionDigits: 1 }) + ' °C'; }
  function uhr(iso) { return new Date(iso).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }); }
  function tag(iso) { return new Date(iso).toLocaleDateString('de-AT'); }
  function grenzeText(p) {
    if (p.min_c != null && p.max_c != null) return grad(p.min_c) + ' bis ' + grad(p.max_c);
    if (p.max_c != null) return 'höchstens ' + grad(p.max_c);
    if (p.min_c != null) return 'mindestens ' + grad(p.min_c);
    return 'keine Grenze';
  }
  function imRahmen(p, v) { return (p.min_c == null || v >= Number(p.min_c)) && (p.max_c == null || v <= Number(p.max_c)); }
  function kuerzel() { try { return localStorage.getItem('netcook_kuerzel') || ''; } catch (e) { return ''; } }
  function angemeldet() { return N && N.session && N.session(); }
  function tagesbeginn() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); }

  function laden() {
    if (!angemeldet()) { zeichnen(); return; }
    Promise.all([
      N.abfrage(function () { return N.sb.from('haccp_punkte').select('*').order('created_at'); }),
      N.abfrage(function () { return N.sb.from('haccp_eintraege').select('*').gte('zeitpunkt', tagesbeginn()).order('zeitpunkt', { ascending: false }); })
    ]).then(function (r) {
      if (r[0].error || r[1].error) { say('HACCP-Daten konnten nicht geladen werden'); return; }
      punkte = r[0].data || []; heute = r[1].data || []; geladen = true; zeichnen();
    });
  }

  function eintragen(row, fertig) {
    var k = kuerzel();
    if (!k) { say('Bitte zuerst dein Kürzel eintragen'); var f = document.getElementById('haccpKuerzel'); if (f) f.focus(); return; }
    row.kuerzel = k;
    N.abfrage(function () { return N.sb.from('haccp_eintraege').insert(row).select().single(); }).then(function (r) {
      if (r.error) { say('Speichern fehlgeschlagen'); return; }
      heute.unshift(r.data); say(r.data.ok ? 'Eingetragen ✓' : 'Eingetragen – Abweichung dokumentiert'); if (fertig) fertig(); zeichnen();
    });
  }

  /* ---------- Gerüst ---------- */
  function zeichnen() {
    clear(root);
    var kopf = el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'HACCP' }),
      el('p', { class: 'subT', text: 'Tägliche Aufzeichnungen für Temperaturen, Wareneingang und Reinigung. Ersetzt nicht dein HACCP-Konzept, sondern hilft beim Dokumentieren.' })
    ]);
    root.appendChild(kopf);
    if (!angemeldet()) {
      kopf.appendChild(el('p', { class: 'subT', text: 'Die Aufzeichnungen werden in deinem Konto gespeichert. Bitte zuerst anmelden.' }));
      kopf.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Anmelden', onclick: function () { N && N.zumKonto(); } }));
      return;
    }
    var ki = el('input', { type: 'text', id: 'haccpKuerzel', maxlength: '8', value: kuerzel(), placeholder: 'z. B. MK', style: 'width:6rem;text-transform:uppercase', 'aria-label': 'Dein Kürzel' });
    ki.addEventListener('input', function () { try { localStorage.setItem('netcook_kuerzel', ki.value.trim().toUpperCase().slice(0, 8)); } catch (e) {} });
    kopf.appendChild(el('label', { class: 'kalkFeld', style: 'display:flex;align-items:center;gap:.6rem' }, [el('span', { text: 'Dein Kürzel', style: 'margin:0' }), ki]));
    var tabs = el('div', { class: 'ntabs', role: 'tablist', style: 'grid-template-columns:repeat(2,minmax(0,1fr));margin-top:.6rem' });
    TABS.forEach(function (t) {
      tabs.appendChild(el('button', { role: 'tab', 'aria-selected': String(tab === t[0]), class: tab === t[0] ? 'on' : '', text: t[1], onclick: function () { tab = t[0]; zeichnen(); } }));
    });
    kopf.appendChild(tabs);
    if (!geladen) { root.appendChild(el('p', { class: 'subT', text: 'Lade …' })); return; }
    ({ temp: temperaturen, eingang: wareneingang, reinigung: reinigung, verlauf: verlauf })[tab]();
  }

  function heuteListe(art) {
    var box = el('div', { class: 'card pad' });
    var e = heute.filter(function (x) { return x.art === art; });
    box.appendChild(el('h2', { class: 'secT', text: 'Heute eingetragen' }));
    if (!e.length) { box.appendChild(el('p', { class: 'subT', text: 'Noch nichts.' })); return box; }
    e.forEach(function (x) {
      var z = el('div', { class: 'haccpZeile' + (x.ok ? '' : ' abw') }, [
        el('span', { class: 'hz1', text: uhr(x.zeitpunkt) }),
        el('span', { class: 'hz2', text: x.objekt + (x.ware ? ' · ' + x.ware : '') + (x.wert_c != null ? ' · ' + grad(x.wert_c) : '') + (x.ok ? '' : ' · ABWEICHUNG') + (x.massnahme ? ' – ' + x.massnahme : '') }),
        el('span', { class: 'hz1', text: x.kuerzel })
      ]);
      if (new Date() - new Date(x.created_at) < 12 * 3600 * 1000) z.appendChild(el('button', { class: 'kalkX', 'aria-label': 'Eintrag löschen', text: '×', onclick: function (ev) {
        var b = ev.currentTarget; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = '?'; say('Nochmal tippen zum Löschen'); return; }
        N.abfrage(function () { return N.sb.from('haccp_eintraege').delete().eq('id', x.id); }).then(function (r) {
          if (r.error) { say('Löschen nicht möglich'); return; }
          heute = heute.filter(function (y) { return y.id !== x.id; }); zeichnen();
        });
      } }));
      box.appendChild(z);
    });
    return box;
  }

  /* ---------- Temperaturen ---------- */
  function temperaturen() {
    var box = el('div', { class: 'card pad' }); root.appendChild(box);
    box.appendChild(el('h2', { class: 'secT', text: 'Messpunkte' }));
    if (!punkte.length) {
      box.appendChild(el('p', { class: 'subT', text: 'Lege deine Kühl- und Warmhaltestellen an. Die Grenzwerte legst du laut deinem HACCP-Konzept fest.' }));
      box.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.2rem', text: 'Beispiel-Messpunkte anlegen', onclick: function () {
        N.abfrage(function () { return N.sb.from('haccp_punkte').insert(STANDARD).select(); }).then(function (r) {
          if (r.error) { say('Anlegen fehlgeschlagen'); return; } punkte = r.data; zeichnen(); say('Grenzwerte bitte prüfen und anpassen');
        });
      } }));
    }
    var heuteGemessen = {}; heute.forEach(function (x) { if (x.art === 'temperatur') heuteGemessen[x.objekt] = true; });
    punkte.forEach(function (p) {
      var v = el('input', { type: 'text', inputmode: 'decimal', placeholder: '°C', style: 'width:5rem', 'aria-label': 'Temperatur ' + p.name });
      var mass = el('input', { type: 'text', placeholder: 'Maßnahme bei Abweichung', style: 'width:100%;margin-top:.4rem', hidden: 'hidden', 'aria-label': 'Maßnahme ' + p.name });
      v.addEventListener('input', function () { var w = zahl(v.value); mass.hidden = w == null || imRahmen(p, w); });
      box.appendChild(el('div', { class: 'haccpPunkt' }, [
        el('div', { style: 'flex:1;min-width:9rem' }, [el('div', { class: 'n1', text: p.name + (heuteGemessen[p.name] ? ' ✓' : '') }), el('div', { class: 'n2', text: grenzeText(p) })]),
        v,
        el('button', { class: 'action dark', style: 'width:auto;padding:0 1rem;margin:0', text: 'Eintragen', onclick: function () {
          var w = zahl(v.value); if (w == null) { say('Bitte Temperatur eingeben'); return; }
          var ok = imRahmen(p, w);
          if (!ok && mass.value.trim().length < 3) { mass.hidden = false; mass.focus(); say('Abweichung: Bitte Maßnahme eintragen'); return; }
          eintragen({ art: 'temperatur', objekt: p.name, wert_c: w, ok: ok, massnahme: ok ? null : mass.value.trim().slice(0, 500) });
        } }),
        mass
      ]));
    });
    if (punkte.length) box.appendChild(punkteVerwalten());
    root.appendChild(heuteListe('temperatur'));
  }
  function punkteVerwalten() {
    var d = el('details', { class: 'haccpVerwalten' }, [el('summary', { text: 'Messpunkte bearbeiten' })]);
    punkte.forEach(function (p) {
      var n = el('input', { type: 'text', value: p.name, 'aria-label': 'Name', style: 'flex:1;min-width:8rem' });
      var mi = el('input', { type: 'text', inputmode: 'decimal', value: p.min_c == null ? '' : String(p.min_c), placeholder: 'min', 'aria-label': 'Minimum °C', style: 'width:4.2rem' });
      var ma = el('input', { type: 'text', inputmode: 'decimal', value: p.max_c == null ? '' : String(p.max_c), placeholder: 'max', 'aria-label': 'Maximum °C', style: 'width:4.2rem' });
      d.appendChild(el('div', { class: 'haccpPunkt' }, [n, mi, ma,
        el('button', { class: 'action', style: 'width:auto;padding:0 .8rem;margin:0', text: 'OK', onclick: function () {
          var row = { name: n.value.trim().slice(0, 60), min_c: zahl(mi.value), max_c: zahl(ma.value) };
          if (!row.name) { say('Name fehlt'); return; }
          N.abfrage(function () { return N.sb.from('haccp_punkte').update(row).eq('id', p.id).select().single(); }).then(function (r) {
            if (r.error) { say('Speichern fehlgeschlagen'); return; } Object.assign(p, r.data); say('Gespeichert'); zeichnen();
          });
        } }),
        el('button', { class: 'kalkX', 'aria-label': 'Messpunkt löschen', text: '×', onclick: function (ev) {
          var b = ev.currentTarget; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = '?'; say('Nochmal tippen zum Löschen (Aufzeichnungen bleiben)'); return; }
          N.abfrage(function () { return N.sb.from('haccp_punkte').delete().eq('id', p.id); }).then(function (r) {
            if (r.error) { say('Löschen fehlgeschlagen'); return; } punkte = punkte.filter(function (x) { return x.id !== p.id; }); zeichnen();
          });
        } })
      ]));
    });
    var nn = el('input', { type: 'text', placeholder: 'Neuer Messpunkt, z. B. Kühlhaus Fleisch', 'aria-label': 'Neuer Messpunkt', style: 'flex:1;min-width:10rem' });
    d.appendChild(el('div', { class: 'haccpPunkt' }, [nn, el('button', { class: 'action', style: 'width:auto;padding:0 .9rem;margin:0', text: '+ Anlegen', onclick: function () {
      var name = nn.value.trim(); if (!name) return;
      N.abfrage(function () { return N.sb.from('haccp_punkte').insert({ name: name.slice(0, 60), max_c: 4 }).select().single(); }).then(function (r) {
        if (r.error) { say('Anlegen fehlgeschlagen'); return; } punkte.push(r.data); zeichnen(); say('Grenzwert auf 4 °C gesetzt – bitte anpassen');
      });
    } })]));
    d.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem', text: 'Übliche Richtwerte (bitte an dein Konzept und die Ware anpassen): Kühlung höchstens 4 °C (Hackfleisch, Fisch oft strenger), Tiefkühlung höchstens −18 °C, Warmhalten mindestens 65 °C.' }));
    return d;
  }

  /* ---------- Wareneingang ---------- */
  function wareneingang() {
    var box = el('div', { class: 'card pad' }); root.appendChild(box);
    box.appendChild(el('h2', { class: 'secT', text: 'Ware annehmen' }));
    var lf = el('input', { type: 'text', placeholder: 'Lieferant', 'aria-label': 'Lieferant', style: 'width:100%' });
    var wa = el('input', { type: 'text', placeholder: 'Ware, z. B. Hendlbrust 5 kg', 'aria-label': 'Ware', style: 'width:100%;margin-top:.4rem' });
    var te = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'Kerntemp. °C (optional)', 'aria-label': 'Temperatur', style: 'width:100%;margin-top:.4rem' });
    box.appendChild(lf); box.appendChild(wa); box.appendChild(te);
    var checks = [['verp', 'Verpackung unbeschädigt'], ['mhd', 'MHD / Verbrauchsdatum in Ordnung'], ['opt', 'Aussehen, Geruch in Ordnung'], ['kz', 'Kennzeichnung / Allergene vorhanden']];
    var cbs = {};
    checks.forEach(function (c) { var cb = el('input', { type: 'checkbox' }); cb.checked = true; cbs[c[0]] = cb; box.appendChild(el('label', { class: 'haccpCheck' }, [cb, ' ' + c[1]])); });
    var mass = el('input', { type: 'text', placeholder: 'Maßnahme, z. B. Ware zurückgewiesen', 'aria-label': 'Maßnahme', style: 'width:100%;margin-top:.4rem' });
    box.appendChild(mass);
    box.appendChild(el('button', { class: 'action dark', text: 'Wareneingang eintragen', onclick: function () {
      if (!lf.value.trim() || !wa.value.trim()) { say('Bitte Lieferant und Ware eintragen'); return; }
      var mangel = checks.filter(function (c) { return !cbs[c[0]].checked; }).map(function (c) { return c[1]; });
      var ok = !mangel.length;
      if (!ok && mass.value.trim().length < 3) { mass.focus(); say('Mangel: Bitte Maßnahme eintragen'); return; }
      eintragen({ art: 'wareneingang', objekt: lf.value.trim().slice(0, 120), ware: wa.value.trim().slice(0, 120), wert_c: zahl(te.value), ok: ok,
        massnahme: ok ? null : ('Mangel: ' + mangel.join(', ') + '. ' + mass.value.trim()).slice(0, 500) }, function () { wa.value = ''; te.value = ''; mass.value = ''; });
    } }));
    root.appendChild(heuteListe('wareneingang'));
  }

  /* ---------- Reinigung ---------- */
  var BEREICHE = ['Arbeitsflächen', 'Schneidbretter & Messer', 'Kühlschränke innen', 'Herd & Abzug', 'Böden', 'Spüle & Abfluss', 'Abfallbehälter'];
  function reinigung() {
    var box = el('div', { class: 'card pad' }); root.appendChild(box);
    box.appendChild(el('h2', { class: 'secT', text: 'Gereinigt' }));
    var erledigt = {}; heute.forEach(function (x) { if (x.art === 'reinigung') erledigt[x.objekt] = true; });
    BEREICHE.forEach(function (b) {
      box.appendChild(el('div', { class: 'haccpPunkt' }, [
        el('div', { class: 'n1', style: 'flex:1', text: b + (erledigt[b] ? ' ✓' : '') }),
        el('button', { class: 'action' + (erledigt[b] ? '' : ' dark'), style: 'width:auto;padding:0 1rem;margin:0', text: erledigt[b] ? 'Nochmal' : 'Erledigt', onclick: function () { eintragen({ art: 'reinigung', objekt: b, ok: true }); } })
      ]));
    });
    var an = el('input', { type: 'text', placeholder: 'Anderer Bereich', 'aria-label': 'Anderer Bereich', style: 'flex:1;min-width:9rem' });
    box.appendChild(el('div', { class: 'haccpPunkt' }, [an, el('button', { class: 'action', style: 'width:auto;padding:0 1rem;margin:0', text: 'Erledigt', onclick: function () {
      if (!an.value.trim()) return; eintragen({ art: 'reinigung', objekt: an.value.trim().slice(0, 120), ok: true });
    } })]));
    root.appendChild(heuteListe('reinigung'));
  }

  /* ---------- Verlauf & Export ---------- */
  var monatDaten = [];
  function verlauf() {
    var box = el('div', { class: 'card pad' }); root.appendChild(box);
    var jetzt = new Date(), mw = jetzt.getFullYear() + '-' + String(jetzt.getMonth() + 1).padStart(2, '0');
    var mi = el('input', { type: 'month', value: mw, 'aria-label': 'Monat', class: 'bFeld', style: 'width:auto' });
    var tab2 = el('div', {});
    var knoepfe = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;margin:.6rem 0' }, [
      el('button', { class: 'action dark', style: 'width:auto;padding:0 1.1rem;margin:0', text: 'CSV herunterladen', onclick: csv }),
      el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem;margin:0', text: 'Drucken / PDF', onclick: drucken })
    ]);
    box.appendChild(el('h2', { class: 'secT', text: 'Monatsübersicht' }));
    box.appendChild(mi); box.appendChild(knoepfe); box.appendChild(tab2);
    function holen() {
      var t = (mi.value || mw).split('-'), von = new Date(+t[0], +t[1] - 1, 1), bis = new Date(+t[0], +t[1], 1);
      clear(tab2); tab2.appendChild(el('p', { class: 'subT', text: 'Lade …' }));
      N.abfrage(function () { return N.sb.from('haccp_eintraege').select('*').gte('zeitpunkt', von.toISOString()).lt('zeitpunkt', bis.toISOString()).order('zeitpunkt').limit(5000); }).then(function (r) {
        clear(tab2);
        if (r.error) { tab2.appendChild(el('p', { class: 'subT', text: 'Fehler beim Laden.' })); return; }
        monatDaten = r.data || [];
        var abw = monatDaten.filter(function (x) { return !x.ok; }).length;
        tab2.appendChild(el('p', { class: 'subT', text: monatDaten.length + ' Einträge' + (abw ? ', davon ' + abw + ' mit Abweichung' : '') }));
        monatDaten.slice(-60).reverse().forEach(function (x) {
          tab2.appendChild(el('div', { class: 'haccpZeile' + (x.ok ? '' : ' abw') }, [
            el('span', { class: 'hz1', text: new Date(x.zeitpunkt).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' }) + ' ' + uhr(x.zeitpunkt) }),
            el('span', { class: 'hz2', text: x.objekt + (x.ware ? ' · ' + x.ware : '') + (x.wert_c != null ? ' · ' + grad(x.wert_c) : '') + (x.massnahme ? ' – ' + x.massnahme : '') }),
            el('span', { class: 'hz1', text: x.kuerzel })
          ]));
        });
        if (monatDaten.length > 60) tab2.appendChild(el('p', { class: 'subT', text: 'Ältere Einträge sind im Export enthalten.' }));
      });
    }
    mi.addEventListener('change', holen); holen();
  }
  var ART = { temperatur: 'Temperatur', wareneingang: 'Wareneingang', reinigung: 'Reinigung' };
  function csv() {
    if (!monatDaten.length) { say('Keine Einträge in diesem Monat'); return; }
    function q(s) { s = s == null ? '' : String(s); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
    var zeilen = [['Datum', 'Uhrzeit', 'Art', 'Objekt/Lieferant', 'Ware', 'Temperatur °C', 'In Ordnung', 'Maßnahme', 'Kürzel'].map(q).join(';')];
    monatDaten.forEach(function (x) {
      zeilen.push([tag(x.zeitpunkt), uhr(x.zeitpunkt), ART[x.art], x.objekt, x.ware, x.wert_c == null ? '' : String(x.wert_c).replace('.', ','), x.ok ? 'ja' : 'nein', x.massnahme, x.kuerzel].map(q).join(';'));
    });
    var blob = new Blob(['﻿' + zeilen.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'HACCP-' + new Date(monatDaten[0].zeitpunkt).toISOString().slice(0, 7) + '.csv' });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function drucken() {
    if (!monatDaten.length) { say('Keine Einträge in diesem Monat'); return; }
    var d = document.getElementById('druckBereich');
    if (!d) { d = el('div', { id: 'druckBereich' }); document.body.appendChild(d); }
    clear(d);
    var p = N.profil && N.profil();
    d.appendChild(el('h1', { text: 'HACCP-Aufzeichnungen ' + new Date(monatDaten[0].zeitpunkt).toLocaleDateString('de-AT', { month: 'long', year: 'numeric' }) }));
    if (p && (p.betrieb || p.name)) d.appendChild(el('p', { text: [p.betrieb, p.name, p.ort].filter(Boolean).join(' · ') }));
    var t = el('table', { class: 'zeit' }); d.appendChild(t);
    t.appendChild(el('tr', {}, ['Datum', 'Zeit', 'Art', 'Objekt', 'Wert', 'OK', 'Maßnahme', 'Kürzel'].map(function (h) { return el('th', { text: h }); })));
    monatDaten.forEach(function (x) {
      t.appendChild(el('tr', {}, [tag(x.zeitpunkt), uhr(x.zeitpunkt), ART[x.art], x.objekt + (x.ware ? ' · ' + x.ware : ''), x.wert_c == null ? '' : grad(x.wert_c), x.ok ? 'ja' : 'NEIN', x.massnahme || '', x.kuerzel].map(function (v) { return el('td', { text: v }); })));
    });
    d.appendChild(el('p', { class: 'legende', text: 'Erstellt mit Netcook am ' + new Date().toLocaleString('de-AT') + '. Unterschrift Verantwortliche/r: ______________________' }));
    document.body.classList.add('drucken');
    setTimeout(function () { window.print(); }, 50);
  }

  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'haccp') { laden(); zeichnen(); } });
  if (N && N.beiAnmeldung) N.beiAnmeldung(function () { geladen = false; if (document.getElementById('v-haccp').classList.contains('on')) laden(); });
  zeichnen();
})();
