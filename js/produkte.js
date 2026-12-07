/* NETCOOK · Einkauf: "Wer hat X?" und Sortimentspflege für Lieferanten
   Preise gibt es nur auf Anfrage; Kontakt per WhatsApp-Link.
   Nutzerdaten nur per textContent. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('produktRoot');
  if (!root) return;

  var KAT = [['gemuese','Gemüse'],['obst','Obst'],['kraeuter','Kräuter'],['fleisch','Fleisch'],['wild','Wild'],['fisch','Fisch'],
             ['milch','Milch & Käse'],['getreide','Getreide & Mehl'],['gewuerze','Gewürze'],['oele','Öle & Essig'],['getraenke','Getränke'],['sonstiges','Sonstiges']];
  var KATNAME = {}; KAT.forEach(function (k) { KATNAME[k[0]] = k[1]; });
  var LAND = { AT: 'Österreich', DE: 'Deutschland', CH: 'Schweiz' };
  var such = { q: '', kat: '', land: '', bio: false }, ladeNr = 0, bearbeite = null, loeschFrage = null;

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
  function auswahl(id, opts, wert, leer) {
    var s = el('select', { id: id, class: 'bFeld' });
    if (leer) s.appendChild(el('option', { value: '', text: leer }));
    opts.forEach(function (o) { s.appendChild(el('option', { value: o[0], text: o[1] })); });
    s.value = wert || ''; return s;
  }
  function gruppe(label, id, input) { return el('div', { class: 'bGruppe' }, [el('label', { for: id, text: label }), input]); }
  function eingabe(id, wert, opts) {
    opts = opts || {};
    var i = el('input', { id: id, class: 'bFeld', type: opts.type || 'text', maxlength: opts.max || 120, placeholder: opts.ph || '' });
    i.value = wert == null ? '' : wert; return i;
  }
  function alter(iso) {
    var t = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    return { tage: t, text: t <= 0 ? 'heute aktualisiert' : t === 1 ? 'gestern aktualisiert' : 'vor ' + t + ' Tagen aktualisiert' };
  }
  function istLieferant() { var p = N && N.profil && N.profil(); return !!(p && p.rolle === 'lieferant'); }

  var suchBox = el('div', { class: 'card pad' });
  var ergebnis = el('div', {});
  var sortiment = el('div', {});
  root.appendChild(suchBox); root.appendChild(ergebnis); root.appendChild(sortiment);

  /* ---------- Suche ---------- */
  function renderSuche() {
    clear(suchBox);
    suchBox.appendChild(el('h1', { class: 'secT', text: 'Wer hat es?' }));
    suchBox.appendChild(el('p', { class: 'subT', text: 'Finde Lieferanten im DACH-Raum für das, was dir noch fehlt. Preise und genaue Lieferzeiten erfragst du direkt beim Lieferanten.' }));
    var q = eingabe('pSuche', such.q, { type: 'search', max: 80, ph: 'z.B. Miso, Rehrücken, Bärlauch' });
    q.className = 'bSuche'; q.setAttribute('aria-label', 'Lebensmittel suchen');
    var t = null;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { such.q = q.value.trim(); laden(); }, 300); });
    suchBox.appendChild(q);
    var reihe = el('div', { style: 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;margin-top:.25rem' });
    var k = auswahl('pKat', KAT, such.kat, 'Alle Kategorien'); k.setAttribute('aria-label', 'Kategorie');
    k.addEventListener('change', function () { such.kat = k.value; laden(); });
    var l = auswahl('pLand', [['AT','Österreich'],['DE','Deutschland'],['CH','Schweiz']], such.land, 'Alle Länder'); l.setAttribute('aria-label', 'Land des Lieferanten');
    l.addEventListener('change', function () { such.land = l.value; laden(); });
    reihe.appendChild(k); reihe.appendChild(l);
    suchBox.appendChild(reihe);
    var b = el('input', { type: 'checkbox', id: 'pBio', style: 'width:24px;height:24px;accent-color:var(--green)' }); b.checked = such.bio;
    b.addEventListener('change', function () { such.bio = b.checked; laden(); });
    suchBox.appendChild(el('label', { for: 'pBio', style: 'display:flex;gap:.6rem;align-items:center;margin-top:.6rem;min-height:44px' }, [b, 'Nur Bio']));
  }

  function filterText(s) { return s.replace(/[,()*:\\."'%]/g, ' ').replace(/\s+/g, ' ').trim(); }

  function laden() {
    clear(ergebnis);
    if (!N || !N.sb) { ergebnis.appendChild(el('p', { class: 'subT', text: 'Online-Bereich noch nicht eingerichtet.' })); return; }
    if (!N.session()) {
      ergebnis.appendChild(el('div', { class: 'card pad' }, [
        el('p', { class: 'subT', text: 'Die Lieferanten-Suche ist für angemeldete Köche und Lieferanten.' }),
        el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zur Anmeldung', onclick: function () { N.zumKonto(); } })
      ]));
      return;
    }
    var nr = ++ladeNr;
    ergebnis.appendChild(el('p', { class: 'subT', text: 'Suche …' }));
    var t = filterText(such.q);
    N.abfrage(function () {
      var query = N.sb.from('produkte')
        .select('id,lieferant,name,kategorie,einheit,mindestmenge,lieferzeit_tage,liefertage,herkunft,bio,notiz,updated_at,profiles!inner(betrieb,name,ort,land,liefergebiet,whatsapp,website,gruendungspartner)')
        .eq('verfuegbar', true).order('updated_at', { ascending: false }).limit(60);
      if (such.kat) query = query.eq('kategorie', such.kat);
      if (such.bio) query = query.eq('bio', true);
      if (such.land) query = query.eq('profiles.land', such.land);
      if (t) query = query.or('name.ilike."*' + t + '*",suche.wfts(german)."' + t + '"');
      return query;
    }).then(function (r) {
      if (nr !== ladeNr) return;
      clear(ergebnis);
      if (r.error) { ergebnis.appendChild(N.fehlerBox(r)); return; }
      if (!r.data.length) {
        ergebnis.appendChild(el('p', { class: 'subT', text: t ? 'Noch kein Lieferant führt „' + such.q + '“. Das Netzwerk wächst gerade.' : 'Noch keine Produkte eingetragen.' }));
        if (t && window.NETCOOK_AUSHELFEN) ergebnis.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Kolleg:innen fragen, wer aushelfen kann', onclick: function () { window.NETCOOK_AUSHELFEN.fragen(such.q); } }));
        return;
      }
      ergebnis.appendChild(el('p', { class: 'subT', style: 'font-size:.85rem', text: r.data.length + (r.data.length === 1 ? ' Treffer' : ' Treffer') }));
      r.data.forEach(function (p) { ergebnis.appendChild(treffer(p)); });
      if (t && window.NETCOOK_AUSHELFEN) ergebnis.appendChild(el('button', { class: 'linkBtn', style: 'padding:.8rem 0', text: 'Eilig? Kolleg:innen fragen, wer mit „' + such.q + '“ aushelfen kann', onclick: function () { window.NETCOOK_AUSHELFEN.fragen(such.q); } }));
    });
  }

  function treffer(p) {
    var f = p.profiles || {};
    var firma = f.betrieb || f.name || 'Lieferant';
    var a = alter(p.updated_at);
    var fakten = [
      p.einheit ? 'Einheit: ' + p.einheit : '',
      p.mindestmenge ? 'ab ' + p.mindestmenge : '',
      p.lieferzeit_tage != null ? 'Lieferzeit ca. ' + p.lieferzeit_tage + (p.lieferzeit_tage === 1 ? ' Tag' : ' Tage') : '',
      p.liefertage ? 'liefert ' + p.liefertage : ''
    ].filter(Boolean).join(' · ');
    var acts = [];
    var ich = N.session() && p.lieferant === N.session().user.id;
    if (!ich && window.NETCOOK_CHAT) acts.push(window.NETCOOK_CHAT.knopf(p.lieferant, 'Im Chat anfragen'));
    if (f.whatsapp && !ich) {
      var text = 'Hallo ' + firma + ', ich habe Sie auf Netcook gefunden und interessiere mich für „' + p.name + '“. ' +
        'Welchen Preis und welche Lieferzeit hätten Sie für [MENGE] nach [ORT]?';
      acts.push(el('a', { class: 'nzBtn', href: 'https://wa.me/' + f.whatsapp.replace(/^\+/, '') + '?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener', text: 'Per WhatsApp', style: 'background:transparent;color:var(--green)' }));
    }
    if (/^https:\/\//.test(f.website || '')) acts.push(el('a', { class: 'nzBtn', href: f.website, target: '_blank', rel: 'noopener nofollow', text: 'Website' }));
    return el('article', { class: 'nz' }, [
      el('p', { class: 'eyebrow', text: (KATNAME[p.kategorie] || '') + (p.bio ? ' · Bio' : '') }),
      el('div', { class: 'n1', text: p.name }),
      el('div', { class: 'n2' }, [firma + ' · ' + [f.ort, LAND[f.land]].filter(Boolean).join(', '), f.gruendungspartner && window.NETCOOK_EINLADEN ? ' ' : null, f.gruendungspartner && window.NETCOOK_EINLADEN ? window.NETCOOK_EINLADEN.abzeichen() : null]),
      fakten ? el('div', { class: 'n2', text: fakten }) : null,
      f.liefergebiet ? el('div', { class: 'n2', text: 'Liefergebiet: ' + f.liefergebiet }) : null,
      p.herkunft ? el('div', { class: 'n2', text: 'Herkunft: ' + p.herkunft }) : null,
      p.notiz ? el('div', { class: 'n2', text: p.notiz }) : null,
      el('div', { class: 'n2', style: 'font-size:.8rem' + (a.tage > 60 ? ';color:#9B3B26' : ''), text: 'Preis auf Anfrage · ' + a.text + (a.tage > 60 ? ' – Angaben evtl. veraltet' : '') }),
      acts.length ? el('div', { class: 'nzActs' }, acts) : (ich ? null : el('div', { class: 'n2', style: 'font-size:.8rem', text: 'Kein WhatsApp hinterlegt – Kontakt über das Netzwerk-Profil.' })),
      !ich && window.NETCOOK_MELDEN ? window.NETCOOK_MELDEN.knopf('produkt', p.id) : null
    ]);
  }

  /* ---------- Sortiment (nur Lieferanten) ---------- */
  function renderSortiment() {
    clear(sortiment);
    if (!N || !N.session() || !istLieferant()) return;
    var box = el('div', { class: 'card pad', style: 'border-top:1px solid var(--line);margin-top:1rem' });
    sortiment.appendChild(box);
    box.appendChild(el('h2', { class: 'secT', text: 'Mein Sortiment' }));
    box.appendChild(el('p', { class: 'subT', text: 'Halte deine Angaben aktuell. Köche sehen, wann du zuletzt aktualisiert hast. Nach 60 Tagen wird ein Hinweis angezeigt.' }));
    box.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: bearbeite === 'neu' ? 'Formular schließen' : 'Produkt hinzufügen',
      onclick: function () { bearbeite = bearbeite === 'neu' ? null : 'neu'; renderSortiment(); } }));
    if (bearbeite === 'neu') box.appendChild(formular(null));
    var liste = el('div', {}); box.appendChild(liste);
    liste.appendChild(el('p', { class: 'subT', text: 'Lade …' }));
    N.sb.from('produkte').select('*').eq('lieferant', N.session().user.id).order('updated_at', { ascending: false }).then(function (r) {
      clear(liste);
      if (r.error) { liste.appendChild(el('p', { class: 'subT', text: 'Fehler beim Laden.' })); return; }
      if (!r.data.length) { liste.appendChild(el('p', { class: 'subT', text: 'Noch keine Produkte eingetragen.' })); return; }
      r.data.forEach(function (p) { liste.appendChild(bearbeite === p.id ? formular(p) : eigenesProdukt(p)); });
    });
  }

  function eigenesProdukt(p) {
    var a = alter(p.updated_at);
    var acts = el('div', { class: 'nzActs' });
    if (loeschFrage === p.id) {
      acts.appendChild(el('span', { class: 'n2', style: 'align-self:center', text: '„' + p.name + '“ wirklich löschen?' }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:#9B3B26;border-color:#9B3B26;color:#fff', text: 'Ja, löschen', onclick: function () {
        N.sb.from('produkte').delete().eq('id', p.id).then(function (r) { loeschFrage = null; say(r.error ? 'Löschen fehlgeschlagen' : 'Produkt gelöscht'); renderSortiment(); laden(); }); } }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Abbrechen', onclick: function () { loeschFrage = null; renderSortiment(); } }));
    } else {
      acts.appendChild(el('button', { class: 'nzBtn', text: 'Bestätigen: noch aktuell', onclick: function () {
        N.sb.from('produkte').update({ verfuegbar: p.verfuegbar }).eq('id', p.id).then(function (r) { say(r.error ? 'Fehler' : 'Als aktuell markiert'); renderSortiment(); laden(); }); } }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: p.verfuegbar ? 'Nicht lieferbar' : 'Wieder lieferbar', onclick: function () {
        N.sb.from('produkte').update({ verfuegbar: !p.verfuegbar }).eq('id', p.id).then(function () { renderSortiment(); laden(); }); } }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Bearbeiten', onclick: function () { bearbeite = p.id; renderSortiment(); } }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:#9B3B26;border-color:#9B3B26', text: 'Löschen', onclick: function () { loeschFrage = p.id; renderSortiment(); } }));
    }
    return el('div', { class: 'nz' }, [
      el('div', { class: 'n1', text: p.name + (p.verfuegbar ? '' : ' (nicht lieferbar)') }),
      el('div', { class: 'n2', text: [KATNAME[p.kategorie], p.einheit, p.mindestmenge ? 'ab ' + p.mindestmenge : '', p.lieferzeit_tage != null ? p.lieferzeit_tage + ' Tage' : ''].filter(Boolean).join(' · ') }),
      el('div', { class: 'n2', style: 'font-size:.8rem' + (a.tage > 60 ? ';color:#9B3B26' : ''), text: a.text }),
      acts
    ]);
  }

  function formular(p) {
    p = p || {};
    var f = el('div', { class: 'nz', style: 'border-bottom:1px solid var(--line)' });
    f.appendChild(gruppe('Produkt', 'fName', eingabe('fName', p.name, { max: 120, ph: 'z.B. Weißes Miso' })));
    f.appendChild(gruppe('Kategorie', 'fKat', auswahl('fKat', KAT, p.kategorie || 'gemuese')));
    var zwei = el('div', { style: 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem' });
    zwei.appendChild(gruppe('Einheit', 'fEinh', eingabe('fEinh', p.einheit, { max: 30, ph: 'kg, Stück, Kiste' })));
    zwei.appendChild(gruppe('Mindestmenge', 'fMin', eingabe('fMin', p.mindestmenge, { max: 40, ph: '5 kg' })));
    zwei.appendChild(gruppe('Lieferzeit (Tage)', 'fZeit', eingabe('fZeit', p.lieferzeit_tage, { type: 'number', max: 2, ph: '2' })));
    zwei.appendChild(gruppe('Liefertage', 'fTage', eingabe('fTage', p.liefertage, { max: 60, ph: 'Mo + Do' })));
    f.appendChild(zwei);
    f.appendChild(gruppe('Herkunft', 'fHerk', eingabe('fHerk', p.herkunft, { max: 80, ph: 'z.B. Wachau, AT' })));
    f.appendChild(gruppe('Notiz', 'fNotiz', eingabe('fNotiz', p.notiz, { max: 300, ph: 'z.B. nur saisonal März bis Mai' })));
    var bio = el('input', { type: 'checkbox', id: 'fBio', style: 'width:24px;height:24px;accent-color:var(--green)' }); bio.checked = !!p.bio;
    f.appendChild(el('label', { for: 'fBio', style: 'display:flex;gap:.6rem;align-items:center;min-height:44px' }, [bio, 'Bio-zertifiziert']));
    f.appendChild(el('p', { class: 'subT', style: 'font-size:.82rem', text: 'Keine Preise eintragen – Köche fragen sie direkt bei dir an.' }));
    f.appendChild(el('button', { class: 'action dark', text: p.id ? 'Änderungen speichern' : 'Produkt speichern', onclick: function () { speichern(p.id); } }));
    if (p.id) f.appendChild(el('button', { class: 'action gold', text: 'Abbrechen', onclick: function () { bearbeite = null; renderSortiment(); } }));
    return f;
  }

  function speichern(id) {
    var name = v('fName');
    if (name.length < 2) { say('Bitte einen Produktnamen eintragen'); return; }
    var zeit = v('fZeit'), z = zeit === '' ? null : parseInt(zeit, 10);
    if (z != null && (isNaN(z) || z < 0 || z > 60)) { say('Lieferzeit bitte als Tage zwischen 0 und 60'); return; }
    var row = { name: name, kategorie: v('fKat') || 'sonstiges', einheit: v('fEinh'), mindestmenge: v('fMin'), lieferzeit_tage: z,
      liefertage: v('fTage'), herkunft: v('fHerk'), notiz: v('fNotiz'), bio: document.getElementById('fBio').checked };
    var req = id ? N.sb.from('produkte').update(row).eq('id', id) : N.sb.from('produkte').insert(row);
    req.then(function (r) {
      if (r.error) { say('Speichern fehlgeschlagen. Bitte prüfe deine Eingaben und versuch es noch einmal.'); return; }
      bearbeite = null; say('Gespeichert ✓'); renderSortiment(); laden();
    });
  }

  renderSuche();
  laden();
  if (N) N.beiAnmeldung(function () { laden(); renderSortiment(); });
})();
