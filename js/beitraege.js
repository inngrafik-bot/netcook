/* NETCOOK · Rezepte und Ideen (Supabase-Tabelle beitraege)
   Lesen, suchen, veröffentlichen, eigene löschen, fremde melden.
   Nutzerdaten werden nur per textContent gesetzt. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('beitragRoot');
  if (!root) return;

  var filter = 'alle', suche = '', offen = {}, formOffen = false, meldeOffen = null, loeschFrage = null, ladeNr = 0;
  var GRUENDE = [['urheberrecht', 'Urheberrecht verletzt'], ['unangemessen', 'Unangemessen'], ['spam', 'Werbung / Spam'], ['falsch', 'Fachlich gefährlich oder falsch'], ['sonstiges', 'Sonstiges']];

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
  function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function datum(iso) { try { return new Date(iso).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function feld(label, id, opts) {
    opts = opts || {};
    var input = opts.area ? el('textarea', { id: id, rows: opts.rows || 4, maxlength: opts.max || 4000, placeholder: opts.ph || '' })
                          : el('input', { id: id, type: opts.type || 'text', maxlength: opts.max || 120, placeholder: opts.ph || '' });
    input.className = 'bFeld';
    return el('div', { class: 'bGruppe' }, [el('label', { for: id, text: label }), input]);
  }

  /* ---------- Gerüst ---------- */
  var kopf = el('div', { class: 'card pad' });
  var liste = el('div', {});
  root.appendChild(kopf);
  root.appendChild(liste);

  var sucheInput = el('input', { id: 'bSuche', type: 'search', class: 'bSuche', placeholder: 'Suchen: Zutat, Gericht, Stichwort', 'aria-label': 'Rezepte und Ideen durchsuchen' });
  var suchTimer = null;
  sucheInput.addEventListener('input', function () { clearTimeout(suchTimer); suchTimer = setTimeout(function () { suche = sucheInput.value.trim(); laden(); }, 300); });

  var filterLeiste = el('div', { class: 'ntabs', role: 'tablist', 'aria-label': 'Art', style: 'grid-template-columns:repeat(3,minmax(0,1fr))' });
  [['alle', 'Alle'], ['rezept', 'Rezepte'], ['idee', 'Ideen']].forEach(function (f) {
    filterLeiste.appendChild(el('button', { role: 'tab', 'data-bf': f[0], 'aria-selected': String(f[0] === filter), text: f[1],
      onclick: function () { filter = f[0]; filterLeiste.querySelectorAll('[data-bf]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-bf') === filter)); }); laden(); } }));
  });

  var formBox = el('div', {});

  function renderKopf() {
    clear(kopf);
    kopf.appendChild(el('h1', { class: 'secT', text: 'Rezepte & Ideen' }));
    kopf.appendChild(el('p', { class: 'subT', text: 'Aus der Netcook-Community. Deine privaten Rezepte findest du unter „Meine Rezepte“.' }));
    var reihe = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap' });
    reihe.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: formOffen ? 'Formular schließen' : 'Beitrag veröffentlichen',
      onclick: function () {
        if (!N || !N.session()) { say('Zum Veröffentlichen bitte zuerst anmelden'); if (N) N.zumKonto(); return; }
        formOffen = !formOffen; renderKopf();
      } }));
    reihe.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Meine Rezepte', onclick: function () { window.go('mybook'); } }));
    kopf.appendChild(reihe);
    clear(formBox);
    if (formOffen) renderForm();
    kopf.appendChild(formBox);
    kopf.appendChild(el('div', { style: 'margin-top:1rem' }, [sucheInput]));
    kopf.appendChild(filterLeiste);
  }

  /* ---------- Veröffentlichen ---------- */
  var formArt = 'rezept';
  function renderForm() {
    var art = el('div', { class: 'ntabs', role: 'radiogroup', 'aria-label': 'Art des Beitrags', style: 'grid-template-columns:repeat(2,minmax(0,1fr));margin:1rem 0' });
    [['rezept', 'Rezept'], ['idee', 'Idee / Technik']].forEach(function (o) {
      art.appendChild(el('button', { role: 'radio', 'aria-checked': String(formArt === o[0]), 'aria-selected': String(formArt === o[0]), text: o[1],
        onclick: function () { formArt = o[0]; clear(formBox); renderForm(); } }));
    });
    formBox.appendChild(art);
    formBox.appendChild(feld('Titel', 'bTitel', { max: 120, ph: formArt === 'rezept' ? 'z.B. Rehrücken mit Quittenjus' : 'z.B. Kalt angesetzter Fond' }));
    if (formArt === 'rezept') {
      formBox.appendChild(feld('Portionen', 'bPort', { type: 'number', max: 3, ph: '4' }));
      formBox.appendChild(feld('Zutaten (eine pro Zeile)', 'bZut', { area: true, max: 3000, rows: 5, ph: '800 g Rehrücken\n2 Quitten' }));
      formBox.appendChild(feld('Zubereitung', 'bZub', { area: true, max: 6000, rows: 6 }));
    } else {
      formBox.appendChild(feld('Beschreibung', 'bText', { area: true, max: 4000, rows: 6 }));
    }
    formBox.appendChild(feld('Stichwörter (mit Komma trennen)', 'bTags', { max: 300, ph: 'Wild, Herbst, Fermentation' }));
    formBox.appendChild(el('p', { class: 'subT', style: 'font-size:.82rem', text: 'Veröffentliche nur eigene Rezepte und Texte. Abgeschriebene Inhalte aus Büchern oder Websites verletzen Urheberrecht und werden entfernt. Sichtbar für alle angemeldeten Nutzer.' }));
    formBox.appendChild(el('button', { class: 'action dark', text: 'Veröffentlichen', onclick: speichern }));
  }

  function speichern() {
    var titel = v('bTitel');
    if (titel.length < 3) { say('Bitte einen Titel mit mindestens 3 Zeichen'); return; }
    var row = { art: formArt, titel: titel,
      tags: v('bTags').split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 12) };
    if (formArt === 'rezept') {
      row.zutaten = v('bZut'); row.zubereitung = v('bZub');
      var p = parseInt(v('bPort'), 10); if (p > 0 && p <= 500) row.portionen = p;
      if (!row.zutaten || !row.zubereitung) { say('Bitte Zutaten und Zubereitung ausfüllen'); return; }
    } else {
      row.text = v('bText');
      if (!row.text) { say('Bitte eine Beschreibung schreiben'); return; }
    }
    N.sb.from('beitraege').insert(row).then(function (r) {
      if (r.error) { say('Veröffentlichen fehlgeschlagen. Bitte prüfe deine Eingaben und versuch es noch einmal.'); return; }
      formOffen = false; renderKopf(); say('Veröffentlicht ✓'); laden();
    });
  }

  /* ---------- Liste ---------- */
  function laden() {
    clear(liste);
    if (!N || !N.sb) { liste.appendChild(el('p', { class: 'subT', text: 'Online-Bereich noch nicht eingerichtet.' })); return; }
    if (!N.session()) {
      liste.appendChild(el('div', { class: 'card pad' }, [
        el('p', { class: 'subT', text: 'Rezepte und Ideen der Community siehst du nach der Anmeldung.' }),
        el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zur Anmeldung', onclick: function () { N.zumKonto(); } })
      ]));
      return;
    }
    var nr = ++ladeNr;
    liste.appendChild(el('p', { class: 'subT', text: 'Lade …' }));
    N.abfrage(function () {
      var q = N.sb.from('beitraege').select('id,autor,art,titel,text,zutaten,zubereitung,portionen,tags,created_at,profiles(name,betrieb,rolle)')
        .order('created_at', { ascending: false }).limit(50);
      if (filter !== 'alle') q = q.eq('art', filter);
      if (suche) q = q.textSearch('suche', suche, { type: 'websearch', config: 'german' });
      return q;
    }).then(function (r) {
      if (nr !== ladeNr) return;
      clear(liste);
      if (r.error) { liste.appendChild(N.fehlerBox(r)); return; }
      if (!r.data.length) { liste.appendChild(el('p', { class: 'subT', text: suche ? 'Nichts gefunden für „' + suche + '“.' : 'Noch keine Beiträge. Mach den Anfang!' })); return; }
      r.data.forEach(function (b) { liste.appendChild(karte(b)); });
    });
  }

  function karte(b) {
    var ich = N.session() && b.autor === N.session().user.id;
    var pr = b.profiles;
    var autor = ich ? 'Du' : (pr ? (pr.rolle === 'lieferant' ? (pr.betrieb || pr.name) : pr.name) : '') || 'Mitglied';
    var istOffen = !!offen[b.id];
    var k = el('article', { class: 'nz bKarte' });
    k.appendChild(el('p', { class: 'eyebrow', text: b.art === 'rezept' ? 'Rezept' : 'Idee' }));
    var titelBtn = el('button', { class: 'bTitel', 'aria-expanded': String(istOffen), text: b.titel,
      onclick: function () { offen[b.id] = !istOffen; k.replaceWith(karte(b)); } });
    k.appendChild(el('h3', { class: 'n1', style: 'margin:0' }, [titelBtn]));
    k.appendChild(el('div', { class: 'n2', text: autor + ' · ' + datum(b.created_at) + (b.portionen ? ' · ' + b.portionen + ' Portionen' : '') }));

    if (!istOffen) {
      var vorschau = (b.art === 'rezept' ? b.zutaten.split('\n').slice(0, 3).join(', ') : b.text).slice(0, 160);
      if (vorschau) k.appendChild(el('div', { class: 'n2', text: vorschau + (vorschau.length >= 160 ? ' …' : '') }));
    } else if (b.art === 'rezept') {
      k.appendChild(el('h4', { class: 'bH', text: 'Zutaten' }));
      k.appendChild(el('ul', { class: 'bZutaten' }, b.zutaten.split('\n').filter(function (z) { return z.trim(); }).map(function (z) { return el('li', { text: z.trim() }); })));
      k.appendChild(el('h4', { class: 'bH', text: 'Zubereitung' }));
      k.appendChild(el('div', { class: 'bText', text: b.zubereitung }));
    } else {
      k.appendChild(el('div', { class: 'bText', text: b.text }));
    }
    if (b.tags && b.tags.length) k.appendChild(el('div', { class: 'tags' }, b.tags.map(function (t) {
      return el('button', { class: 'tg', text: t, 'aria-label': 'Nach ' + t + ' suchen', onclick: function () { sucheInput.value = t; suche = t; laden(); } });
    })));

    if (istOffen) {
      var acts = el('div', { class: 'nzActs' });
      if (ich) {
        if (loeschFrage === b.id) {
          acts.appendChild(el('span', { class: 'n2', style: 'align-self:center', text: 'Wirklich löschen? Das kann nicht rückgängig gemacht werden.' }));
          acts.appendChild(el('button', { class: 'nzBtn', style: 'background:#9B3B26;border-color:#9B3B26;color:#fff', text: 'Ja, löschen', onclick: function () { loeschen(b); } }));
          acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Abbrechen', onclick: function () { loeschFrage = null; k.replaceWith(karte(b)); } }));
        } else {
          acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:#9B3B26;border-color:#9B3B26', text: 'Löschen', onclick: function () { loeschFrage = b.id; k.replaceWith(karte(b)); } }));
        }
      } else if (meldeOffen === b.id) {
        var sel = el('select', { id: 'mGrund', class: 'bFeld', 'aria-label': 'Grund der Meldung' });
        GRUENDE.forEach(function (g) { sel.appendChild(el('option', { value: g[0], text: g[1] })); });
        acts.appendChild(el('div', { style: 'width:100%' }, [sel]));
        acts.appendChild(el('button', { class: 'nzBtn', text: 'Meldung senden', onclick: function () { meldenSenden(b, sel.value); } }));
        acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Abbrechen', onclick: function () { meldeOffen = null; k.replaceWith(karte(b)); } }));
      } else {
        acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--mute);border-color:var(--line2)', text: 'Melden', onclick: function () { meldeOffen = b.id; k.replaceWith(karte(b)); } }));
      }
      k.appendChild(acts);
    }
    return k;
  }

  function loeschen(b) {
    N.sb.from('beitraege').delete().eq('id', b.id).then(function (r) {
      loeschFrage = null;
      if (r.error) { say('Löschen fehlgeschlagen'); return; }
      say('Beitrag gelöscht'); laden();
    });
  }
  function meldenSenden(b, grund) {
    N.sb.from('meldungen').insert({ beitrag: b.id, grund: grund }).then(function (r) {
      meldeOffen = null;
      if (r.error) { say(r.error.code === '23505' ? 'Du hast diesen Beitrag schon gemeldet' : 'Melden fehlgeschlagen'); }
      else say('Danke, die Meldung ist eingegangen');
      laden();
    });
  }

  renderKopf();
  laden();
  if (N) N.beiAnmeldung(function () { laden(); });
})();
