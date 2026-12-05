/* NETCOOK · Kalkulation, Allergene, Portionen, Einkaufsliste
   Gespeichert im eigenen Konto (Tabelle kalkulationen, nur für den Besitzer lesbar). */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('kalkRoot');
  if (!root) return;

  var ALLERGENE = [
    ['A', 'Glutenhaltiges Getreide'], ['B', 'Krebstiere'], ['C', 'Eier'], ['D', 'Fisch'],
    ['E', 'Erdnüsse'], ['F', 'Soja'], ['G', 'Milch / Laktose'], ['H', 'Schalenfrüchte (Nüsse)'],
    ['L', 'Sellerie'], ['M', 'Senf'], ['N', 'Sesam'], ['O', 'Sulfite'], ['P', 'Lupinen'], ['R', 'Weichtiere']
  ];
  // Nur Hinweise aus dem Zutatennamen. Verbindlich ist die Kennzeichnung des Lieferanten.
  var HINWEISE = {
    A: /mehl|weizen|dinkel|roggen|gerste|hafer|brot|semmel|brösel|nudel|pasta|grieß|couscous|bulgur|teig|knödel|nockerl|spätzle/,
    B: /garnele|shrimp|krebs|hummer|languste|scampi|krabbe|gamba/,
    C: /\b(ei|eier|eigelb|eiklar|eidotter|dotter|mayonnaise|mayo)\b/,
    D: /fisch|lachs|forelle|saibling|zander|thunfisch|sardelle|kabeljau|dorsch|hering|karpfen|wels|sardine|makrele/,
    E: /erdnuss/,
    F: /soja|tofu|miso|edamame/,
    G: /milch|butter|obers|sahne|rahm|käse|topfen|quark|joghurt|mascarpone|mozzarella|parmesan|crème|creme fraiche|ricotta/,
    H: /mandel|haselnuss|walnuss|cashew|pistazie|pekan|macadamia|paranuss/,
    L: /sellerie/,
    M: /senf/,
    N: /sesam|tahin/,
    O: /wein|sekt|essig|balsamico|dörr|getrocknete marille/,
    P: /lupine/,
    R: /muschel|auster|tintenfisch|calamar|oktopus|pulpo|schnecke|sepia/
  };
  var EINHEITEN = ['g', 'kg', 'ml', 'l', 'Stk'];
  var BASIS = { g: ['kg', 0.001], kg: ['kg', 1], ml: ['l', 0.001], l: ['l', 1], Stk: ['Stk', 1] };

  var liste = [], aktuell = null, ansicht = 'liste', zielPortionen = null;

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
  function euro(n) { return n == null || !isFinite(n) ? '–' : n.toLocaleString('de-AT', { style: 'currency', currency: 'EUR' }); }
  function pz(n) { return n == null || !isFinite(n) ? '–' : n.toLocaleString('de-AT', { maximumFractionDigits: 1 }) + ' %'; }
  function menge(m, e) {
    if (m == null) return '';
    if (e === 'g' && m >= 1000) { m = m / 1000; e = 'kg'; }
    if (e === 'ml' && m >= 1000) { m = m / 1000; e = 'l'; }
    var r = m >= 100 ? Math.round(m) : Math.round(m * 100) / 100;
    return r.toLocaleString('de-AT') + ' ' + e;
  }

  /* ---------- Rechnen ---------- */
  function kosten(z) {
    var m = zahl(z.m), p = zahl(z.p), a = zahl(z.a) || 100, b = BASIS[z.e];
    if (m == null || p == null || !b || a <= 0) return null;
    return m * b[1] * p / (a / 100);
  }
  function rechnen(k) {
    var gesamt = 0, offen = 0;
    (k.zutaten || []).forEach(function (z) { var c = kosten(z); if (c == null) { if (z.n) offen++; } else gesamt += c; });
    var port = Math.max(1, k.portionen || 1), proPortion = gesamt / port;
    var mw = (zahl(k.mwst) || 0) / 100, ziel = (zahl(k.ziel_wareneinsatz) || 30) / 100;
    var r = { gesamt: gesamt, proPortion: proPortion, offen: offen, vorschlagNetto: proPortion / ziel };
    r.vorschlagBrutto = r.vorschlagNetto * (1 + mw);
    var vp = zahl(k.verkaufspreis);
    if (vp) { r.vpNetto = vp / (1 + mw); r.weIst = proPortion / r.vpNetto * 100; r.rohertrag = r.vpNetto - proPortion; }
    return r;
  }
  function vorschlagAllergene(k) {
    var s = {};
    (k.zutaten || []).forEach(function (z) {
      var n = (z.n || '').toLowerCase();
      Object.keys(HINWEISE).forEach(function (b) { if (HINWEISE[b].test(n)) s[b] = true; });
    });
    return Object.keys(s);
  }
  // „800 g Rehrücken“, „1,5 kg Mehl“, „2 Quitten“, „Salz“
  function zeileLesen(t) {
    t = t.replace(/^[-•*\s]+/, '').trim(); if (!t) return null;
    var m = t.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|stk\.?|stück)?\s+(.+)$/i);
    if (!m) return { n: t.slice(0, 80), m: '', e: 'g', p: '', a: '' };
    var e = (m[2] || 'Stk').toLowerCase(); e = e === 'stück' || e.indexOf('stk') === 0 ? 'Stk' : e;
    return { n: m[3].slice(0, 80), m: m[1].replace('.', ','), e: e, p: '', a: '' };
  }

  /* ---------- Laden / Speichern ---------- */
  function angemeldet() { return N && N.session && N.session(); }
  function laden() {
    if (!angemeldet()) { ansicht = 'liste'; zeichnen(); return; }
    N.abfrage(function () { return N.sb.from('kalkulationen').select('*').order('updated_at', { ascending: false }); }).then(function (r) {
      if (r.error) { say('Kalkulationen konnten nicht geladen werden'); return; }
      liste = r.data || []; if (ansicht === 'liste') zeichnen();
    });
  }
  function speichern(btn) {
    var k = aktuell;
    k.titel = (k.titel || '').trim();
    if (!k.titel) { say('Bitte einen Namen für das Gericht eingeben'); return; }
    var row = { titel: k.titel.slice(0, 120), portionen: Math.min(1000, Math.max(1, parseInt(k.portionen, 10) || 1)),
      zutaten: (k.zutaten || []).filter(function (z) { return (z.n || '').trim(); }).slice(0, 80).map(function (z) {
        return { n: String(z.n).trim().slice(0, 80), m: z.m || '', e: z.e || 'g', p: z.p || '', a: z.a || '' };
      }),
      allergene: (k.allergene || []).slice(), ziel_wareneinsatz: zahl(k.ziel_wareneinsatz) || 30, mwst: zahl(k.mwst) == null ? 10 : zahl(k.mwst),
      verkaufspreis: zahl(k.verkaufspreis), notiz: (k.notiz || '').slice(0, 2000), updated_at: new Date().toISOString() };
    btn.disabled = true;
    N.abfrage(function () {
      return k.id ? N.sb.from('kalkulationen').update(row).eq('id', k.id).select().single()
                  : N.sb.from('kalkulationen').insert(row).select().single();
    }).then(function (r) {
      btn.disabled = false;
      if (r.error) { say('Speichern fehlgeschlagen'); return; }
      aktuell = r.data; say('Gespeichert ✓'); laden();
    });
  }
  function loeschen() {
    if (!aktuell.id) { ansicht = 'liste'; zeichnen(); return; }
    N.abfrage(function () { return N.sb.from('kalkulationen').delete().eq('id', aktuell.id); }).then(function (r) {
      if (r.error) { say('Löschen fehlgeschlagen'); return; }
      say('Gelöscht'); ansicht = 'liste'; aktuell = null; laden(); zeichnen();
    });
  }

  /* ---------- Ansichten ---------- */
  function zeichnen() { clear(root); if (ansicht === 'editor' && aktuell) editor(); else uebersicht(); }

  function uebersicht() {
    var kopf = el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'Kalkulation & Allergene' }),
      el('p', { class: 'subT', text: 'Wareneinsatz pro Portion, Preisvorschlag, Allergenkennzeichnung (A–R) und Einkaufsliste für jede Portionenzahl.' })
    ]);
    root.appendChild(kopf);
    if (!angemeldet()) {
      kopf.appendChild(el('p', { class: 'subT', text: 'Kalkulationen werden in deinem Konto gespeichert und sind nur für dich sichtbar. Bitte zuerst anmelden.' }));
      kopf.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Anmelden', onclick: function () { N && N.zumKonto(); } }));
      return;
    }
    var reihe = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap' });
    reihe.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Neue Kalkulation', onclick: function () {
      aktuell = { titel: '', portionen: 4, zutaten: [{ n: '', m: '', e: 'g', p: '', a: '' }], allergene: [], ziel_wareneinsatz: 30, mwst: 10, verkaufspreis: null, notiz: '' };
      zielPortionen = null; ansicht = 'editor'; zeichnen();
    } }));
    if (liste.length) reihe.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Allergenliste drucken', onclick: drucken }));
    kopf.appendChild(reihe);
    if (!liste.length) { root.appendChild(el('p', { class: 'subT', style: 'padding:0 .3rem', text: 'Noch keine Kalkulationen.' })); return; }
    liste.forEach(function (k) {
      var r = rechnen(k);
      root.appendChild(el('button', { class: 'nz kalkKarte', onclick: function () { aktuell = JSON.parse(JSON.stringify(k)); zielPortionen = null; ansicht = 'editor'; zeichnen(); } }, [
        el('div', { class: 'n1', text: k.titel }),
        el('div', { class: 'n2', text: euro(r.proPortion) + ' Wareneinsatz pro Portion' + (r.weIst ? ' · ' + pz(r.weIst) + ' vom Netto-VK' : '') }),
        el('div', { class: 'n2', text: k.allergene && k.allergene.length ? 'Allergene: ' + k.allergene.join(', ') : 'Allergene: keine angegeben' })
      ]));
    });
  }

  function feld(label, wert, setzen, opts) {
    opts = opts || {};
    var i = el('input', { type: 'text', value: wert == null ? '' : String(wert), inputmode: opts.zahl ? 'decimal' : 'text', 'aria-label': label, placeholder: opts.ph || '' });
    i.addEventListener('input', function () { setzen(i.value); if (opts.neu) opts.neu(); });
    return el('label', { class: 'kalkFeld' }, [el('span', { text: label }), i]);
  }

  function editor() {
    var k = aktuell;
    var box = el('div', { class: 'card pad' });
    root.appendChild(box);
    box.appendChild(el('button', { class: 'linkBtn', text: '← Alle Kalkulationen', onclick: function () { ansicht = 'liste'; zeichnen(); } }));
    box.appendChild(feld('Gericht', k.titel, function (v) { k.titel = v; }, { ph: 'z. B. Rehrücken mit Quitte' }));
    box.appendChild(feld('Rezept ergibt Portionen', k.portionen, function (v) { k.portionen = parseInt(v, 10) || 1; }, { zahl: true, neu: ergebnisNeu }));

    /* Zutaten */
    var zt = el('div', { class: 'card pad' }); root.appendChild(zt);
    zt.appendChild(el('h2', { class: 'secT', text: 'Zutaten' }));
    zt.appendChild(el('p', { class: 'subT', style: 'font-size:.85rem', text: 'Menge für das ganze Rezept. Einkaufspreis netto pro kg, Liter oder Stück. Ausbeute: nutzbarer Anteil nach Putzen/Parieren (z. B. 70 %).' }));
    var zeilen = el('div', {}); zt.appendChild(zeilen);
    function zeilenZeichnen() {
      clear(zeilen);
      k.zutaten.forEach(function (z, i) {
        var sel = el('select', { 'aria-label': 'Einheit' });
        EINHEITEN.forEach(function (e) { var o = el('option', { value: e, text: e }); if (z.e === e) o.selected = true; sel.appendChild(o); });
        var preisLabel = el('span', { text: '€/' + BASIS[z.e || 'g'][0] });
        sel.addEventListener('change', function () { z.e = sel.value; preisLabel.textContent = '€/' + BASIS[z.e][0]; ergebnisNeu(); });
        var kostenTxt = el('span', { class: 'kalkKosten' });
        function k2() { var c = kosten(z); kostenTxt.textContent = c == null ? '' : euro(c); }
        k2();
        function inp(key, ph, w, num) {
          var i = el('input', { type: 'text', value: z[key] || '', placeholder: ph, inputmode: num ? 'decimal' : 'text', style: 'width:' + w, 'aria-label': ph });
          i.addEventListener('input', function () { z[key] = i.value; k2(); ergebnisNeu(); });
          return i;
        }
        zeilen.appendChild(el('div', { class: 'kalkZeile' }, [
          inp('n', 'Zutat', '100%'),
          el('div', { class: 'kalkZahlen' }, [
            inp('m', 'Menge', '5.2rem', true), sel,
            el('label', { class: 'kalkMini' }, [preisLabel, inp('p', 'Preis', '4.6rem', true)]),
            el('label', { class: 'kalkMini' }, [el('span', { text: 'Ausb. %' }), inp('a', '100', '3.4rem', true)]),
            kostenTxt,
            el('button', { class: 'kalkX', 'aria-label': 'Zutat entfernen', text: '×', onclick: function () { k.zutaten.splice(i, 1); zeilenZeichnen(); ergebnisNeu(); } })
          ])
        ]));
      });
    }
    zeilenZeichnen();
    var zr = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem' }); zt.appendChild(zr);
    zr.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem', text: '+ Zutat', onclick: function () {
      if (k.zutaten.length >= 80) { say('Maximal 80 Zutaten'); return; }
      k.zutaten.push({ n: '', m: '', e: 'g', p: '', a: '' }); zeilenZeichnen();
    } }));
    zr.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem', text: 'Zutatenliste einfügen', onclick: function () { importBox.hidden = !importBox.hidden; } }));
    var importBox = el('div', { hidden: 'hidden', style: 'margin-top:.6rem' }); zt.appendChild(importBox);
    var ta = el('textarea', { rows: '5', placeholder: 'Eine Zutat pro Zeile, z. B.\n800 g Rehrücken\n2 Quitten\n0,25 l Rotwein', 'aria-label': 'Zutatenliste' });
    importBox.appendChild(ta);
    var buch = typeof window.buchRezepte === 'function' ? window.buchRezepte() : [];
    if (buch.length) {
      var ws = el('select', { 'aria-label': 'Aus Meine Rezepte' }, [el('option', { value: '', text: 'oder aus „Meine Rezepte“ übernehmen …' })]);
      buch.forEach(function (b, i) { ws.appendChild(el('option', { value: String(i), text: b.name })); });
      ws.addEventListener('change', function () { var b = buch[+ws.value]; if (b) { ta.value = b.ing || ''; if (!k.titel) { k.titel = b.name; zeichnen(); } } });
      importBox.appendChild(ws);
    }
    importBox.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.1rem;margin-top:.4rem', text: 'Übernehmen', onclick: function () {
      var neu = ta.value.split('\n').map(zeileLesen).filter(Boolean);
      if (!neu.length) { say('Keine Zutaten erkannt'); return; }
      k.zutaten = k.zutaten.filter(function (z) { return (z.n || '').trim(); }).concat(neu).slice(0, 80);
      ta.value = ''; importBox.hidden = true; zeilenZeichnen(); ergebnisNeu(); say(neu.length + ' Zutaten übernommen – Preise ergänzen');
    } }));

    /* Ergebnis */
    var er = el('div', { class: 'card pad' }); root.appendChild(er);
    er.appendChild(el('h2', { class: 'secT', text: 'Ergebnis' }));
    var zr2 = el('div', { class: 'kalkFelder' }); er.appendChild(zr2);
    zr2.appendChild(feld('Ziel-Wareneinsatz %', k.ziel_wareneinsatz, function (v) { k.ziel_wareneinsatz = v; }, { zahl: true, neu: ergebnisNeu }));
    zr2.appendChild(feld('MwSt %', k.mwst, function (v) { k.mwst = v; }, { zahl: true, neu: ergebnisNeu }));
    zr2.appendChild(feld('Dein Verkaufspreis brutto €', k.verkaufspreis, function (v) { k.verkaufspreis = v; }, { zahl: true, neu: ergebnisNeu, ph: 'optional' }));
    var werte = el('dl', { class: 'kalkWerte' }); er.appendChild(werte);
    er.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem', text: 'Steuersatz bitte selbst prüfen (z. B. AT Speisen 10 %, Getränke 20 %). Keine Steuerberatung.' }));
    function ergebnisNeu() {
      var r = rechnen(k); clear(werte);
      function z(t, w, stark) { werte.appendChild(el('dt', { text: t })); werte.appendChild(el('dd', { text: w, class: stark ? 'stark' : '' })); }
      z('Wareneinsatz gesamt', euro(r.gesamt));
      z('Wareneinsatz pro Portion', euro(r.proPortion), true);
      z('Preisvorschlag netto', euro(r.vorschlagNetto));
      z('Preisvorschlag brutto', euro(r.vorschlagBrutto), true);
      if (r.weIst != null) {
        z('Wareneinsatz bei deinem Preis', pz(r.weIst), true);
        z('Rohertrag pro Portion (netto)', euro(r.rohertrag));
      }
      if (r.offen) werte.appendChild(el('p', { class: 'kalkHinweis', text: r.offen + (r.offen === 1 ? ' Zutat ist' : ' Zutaten sind') + ' noch ohne Menge oder Preis und nicht eingerechnet.' }));
      portionenNeu();
    }

    /* Allergene */
    var al = el('div', { class: 'card pad' }); root.appendChild(al);
    al.appendChild(el('h2', { class: 'secT', text: 'Allergene' }));
    var chips = el('div', { class: 'kalkChips', role: 'group', 'aria-label': 'Allergene' }); al.appendChild(chips);
    function chipsZeichnen() {
      clear(chips);
      ALLERGENE.forEach(function (a) {
        var an = k.allergene.indexOf(a[0]) >= 0;
        chips.appendChild(el('button', { class: 'kalkChip' + (an ? ' an' : ''), 'aria-pressed': String(an), title: a[1], onclick: function () {
          var i = k.allergene.indexOf(a[0]); if (i >= 0) k.allergene.splice(i, 1); else k.allergene.push(a[0]);
          k.allergene.sort(); chipsZeichnen();
        } }, [el('b', { text: a[0] }), ' ' + a[1]]));
      });
    }
    chipsZeichnen();
    al.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem;margin-top:.6rem', text: 'Vorschlag aus Zutatennamen', onclick: function () {
      var v = vorschlagAllergene(k), neu = v.filter(function (b) { return k.allergene.indexOf(b) < 0; });
      k.allergene = k.allergene.concat(neu).sort(); chipsZeichnen();
      say(neu.length ? 'Ergänzt: ' + neu.join(', ') + ' – bitte prüfen' : 'Keine weiteren Hinweise gefunden');
    } }));
    al.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem', text: 'Der Vorschlag erkennt nur typische Begriffe. Maßgeblich sind die Angaben auf Etikett bzw. Lieferschein – auch versteckte Allergene in Fonds, Gewürzmischungen oder Saucen.' }));

    /* Portionen & Einkauf */
    var po = el('div', { class: 'card pad' }); root.appendChild(po);
    po.appendChild(el('h2', { class: 'secT', text: 'Portionen umrechnen & Einkauf' }));
    po.appendChild(feld('Benötigte Portionen', zielPortionen || k.portionen, function (v) { zielPortionen = parseInt(v, 10) || null; }, { zahl: true, neu: portionenNeu }));
    var ul = el('ul', { class: 'einkaufListe' }); po.appendChild(ul);
    var pr = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem' }); po.appendChild(pr);
    pr.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.1rem', text: 'Einkaufsliste teilen / kopieren', onclick: teilen }));
    pr.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.1rem', text: 'Lieferanten suchen', onclick: function () { window.go('shop'); } }));
    function skaliert() {
      var f = (zielPortionen || k.portionen) / Math.max(1, k.portionen);
      return k.zutaten.filter(function (z) { return (z.n || '').trim(); }).map(function (z) {
        var m = zahl(z.m), a = zahl(z.a) || 100;
        // Einkaufsmenge berücksichtigt die Ausbeute: bei 70 % muss mehr gekauft werden.
        return { n: z.n.trim(), txt: m == null ? '' : menge(m * f / (a / 100), z.e), roh: a < 100 };
      });
    }
    function portionenNeu() {
      clear(ul);
      skaliert().forEach(function (s) {
        var cb = el('input', { type: 'checkbox' });
        ul.appendChild(el('li', {}, [el('label', {}, [cb, ' ' + (s.txt ? s.txt + ' ' : '') + s.n + (s.roh ? ' (Einkauf inkl. Putzverlust)' : '')])]));
      });
    }
    function teilen() {
      var p = zielPortionen || k.portionen;
      var t = 'Einkauf: ' + (k.titel || 'Gericht') + ' für ' + p + ' Portionen\n' + skaliert().map(function (s) { return '• ' + (s.txt ? s.txt + ' ' : '') + s.n; }).join('\n');
      if (navigator.share) navigator.share({ title: 'Einkaufsliste', text: t }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { say('Liste kopiert'); }, function () { say('Kopieren nicht möglich'); });
    }

    /* Notiz + Speichern */
    var nb = el('div', { class: 'card pad' }); root.appendChild(nb);
    var nt = el('textarea', { rows: '3', placeholder: 'Notiz (Anrichten, Lieferant, Saison …)', 'aria-label': 'Notiz' }); nt.value = k.notiz || '';
    nt.addEventListener('input', function () { k.notiz = nt.value; });
    nb.appendChild(nt);
    var sb = el('button', { class: 'action dark', text: 'Speichern', onclick: function () { speichern(sb); } });
    nb.appendChild(sb);
    if (k.id) nb.appendChild(el('button', { class: 'action', style: 'color:#9B3B26', text: 'Kalkulation löschen', onclick: function (ev) {
      var b = ev.currentTarget; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen? Nochmal tippen'; return; } loeschen();
    } }));
    ergebnisNeu();
  }

  /* ---------- Allergenliste drucken ---------- */
  function drucken() {
    var d = document.getElementById('druckBereich');
    if (!d) { d = el('div', { id: 'druckBereich' }); document.body.appendChild(d); }
    clear(d);
    d.appendChild(el('h1', { text: 'Allergeninformation' }));
    var t = el('table', {}); d.appendChild(t);
    t.appendChild(el('tr', {}, [el('th', { text: 'Gericht' }), el('th', { text: 'Allergene' })]));
    liste.slice().sort(function (a, b) { return a.titel.localeCompare(b.titel, 'de'); }).forEach(function (k) {
      t.appendChild(el('tr', {}, [el('td', { text: k.titel }), el('td', { text: (k.allergene || []).join(', ') || '–' })]));
    });
    d.appendChild(el('p', { class: 'legende', text: ALLERGENE.map(function (a) { return a[0] + ' ' + a[1]; }).join(' · ') }));
    d.appendChild(el('p', { class: 'legende', text: 'Stand: ' + new Date().toLocaleDateString('de-AT') + '. Bei Fragen zu Allergenen wenden Sie sich bitte an unser Personal.' }));
    document.body.classList.add('drucken');
    setTimeout(function () { window.print(); }, 50);
  }
  window.addEventListener('afterprint', function () { document.body.classList.remove('drucken'); });

  window.NETCOOK_KALK = { oeffnen: function () { laden(); zeichnen(); }, rechnen: rechnen, zeileLesen: zeileLesen, vorschlag: vorschlagAllergene };
  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'kalk') { if (ansicht === 'liste') laden(); zeichnen(); } });
  if (N && N.beiAnmeldung) N.beiAnmeldung(function () { laden(); });
  zeichnen();
})();
