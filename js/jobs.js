/* NETCOOK · Jobbörse
   Stellenangebote und -gesuche für Küche und Service im DACH-Raum.
   Lesen nur angemeldet, Anzeigen laufen nach 60 Tagen ab (verlängerbar). */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('jobsRoot');
  if (!root) return;

  var POS = { koch: 'Koch/Köchin', sous_chef: 'Sous-Chef', kuechenchef: 'Küchenchef/in', commis: 'Commis / Jungkoch', patissier: 'Patissier', kuechenhilfe: 'Küchenhilfe', lehrling: 'Lehrling', service: 'Service', sonstiges: 'Sonstiges' };
  var ANST = { vollzeit: 'Vollzeit', teilzeit: 'Teilzeit', saison: 'Saison', aushilfe: 'Aushilfe', lehre: 'Lehre' };
  var LAND = { AT: 'Österreich', DE: 'Deutschland', CH: 'Schweiz' };
  var filter = { art: 'angebot', land: '', position: '', q: '' }, daten = [], formOffen = false, offen = {};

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
  function datum(d) { return d ? new Date(d).toLocaleDateString('de-AT') : ''; }
  function auswahl(id, obj, leer, wert) {
    var s = el('select', { id: id, class: 'bFeld' });
    if (leer) s.appendChild(el('option', { value: '', text: leer }));
    Object.keys(obj).forEach(function (k) { var o = el('option', { value: k, text: obj[k] }); if (wert === k) o.selected = true; s.appendChild(o); });
    return s;
  }
  function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }

  function laden() {
    if (!angemeldet()) { zeichnen(); return; }
    N.abfrage(function () {
      var q = N.sb.from('jobs').select('*').eq('art', filter.art).order('created_at', { ascending: false }).limit(200);
      if (filter.land) q = q.eq('land', filter.land);
      if (filter.position) q = q.eq('position', filter.position);
      return q;
    }).then(function (r) {
      if (r.error) { say('Jobs konnten nicht geladen werden'); return; }
      daten = r.data || []; listeZeichnen();
    });
  }

  var listeBox = el('div', {});
  function zeichnen() {
    clear(root);
    var kopf = el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'Jobbörse' }),
      el('p', { class: 'subT', text: 'Stellen in Küche und Service im DACH-Raum. Direkter Kontakt über WhatsApp oder E-Mail, ohne Vermittlungsgebühr.' })
    ]);
    root.appendChild(kopf);
    if (!angemeldet()) {
      kopf.appendChild(el('p', { class: 'subT', text: 'Stellen siehst du nach der Anmeldung.' }));
      kopf.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Anmelden', onclick: function () { N && N.zumKonto(); } }));
      return;
    }
    kopf.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: formOffen ? 'Formular schließen' : 'Anzeige aufgeben', onclick: function () { formOffen = !formOffen; zeichnen(); } }));
    if (formOffen) kopf.appendChild(formular());
    var tabs = el('div', { class: 'ntabs', role: 'tablist', style: 'grid-template-columns:repeat(2,minmax(0,1fr));margin-top:1rem' });
    [['angebot', 'Stellenangebote'], ['gesuch', 'Stellengesuche']].forEach(function (t) {
      tabs.appendChild(el('button', { role: 'tab', 'aria-selected': String(filter.art === t[0]), class: filter.art === t[0] ? 'on' : '', text: t[1], onclick: function () { filter.art = t[0]; zeichnen(); laden(); } }));
    });
    kopf.appendChild(tabs);
    var fl = el('div', { class: 'kalkFelder', style: 'margin-top:.6rem' });
    var sl = auswahl('jFLand', LAND, 'Alle Länder', filter.land); sl.addEventListener('change', function () { filter.land = sl.value; laden(); });
    var sp = auswahl('jFPos', POS, 'Alle Positionen', filter.position); sp.addEventListener('change', function () { filter.position = sp.value; laden(); });
    var sq = el('input', { type: 'search', class: 'bFeld', placeholder: 'Ort oder Stichwort', value: filter.q, 'aria-label': 'Jobs durchsuchen' });
    sq.addEventListener('input', function () { filter.q = sq.value.trim().toLowerCase(); listeZeichnen(); });
    fl.appendChild(sl); fl.appendChild(sp); kopf.appendChild(fl); kopf.appendChild(el('div', { style: 'margin-top:.5rem' }, [sq]));
    root.appendChild(listeBox);
    listeZeichnen();
  }

  function listeZeichnen() {
    clear(listeBox);
    var heute = new Date().toISOString().slice(0, 10);
    var uid = angemeldet() ? N.session().user.id : null;
    var l = daten.filter(function (j) {
      if (j.aktiv_bis < heute && j.autor !== uid) return false;
      if (!filter.q) return true;
      return [j.titel, j.betrieb, j.ort, j.text, POS[j.position]].join(' ').toLowerCase().indexOf(filter.q) >= 0;
    });
    if (!l.length) { listeBox.appendChild(el('p', { class: 'subT', style: 'padding:0 .3rem', text: filter.art === 'angebot' ? 'Keine passenden Stellenangebote.' : 'Keine passenden Stellengesuche.' })); return; }
    var box = el('div', { class: 'card pad' }); listeBox.appendChild(box);
    l.forEach(function (j) { box.appendChild(karte(j, uid, heute)); });
  }

  function karte(j, uid, heute) {
    var k = el('article', { class: 'nz' });
    var eigen = j.autor === uid, abgelaufen = j.aktiv_bis < heute;
    k.appendChild(el('p', { class: 'eyebrow', text: POS[j.position] + ' · ' + ANST[j.anstellung] + (abgelaufen ? ' · abgelaufen' : '') }));
    k.appendChild(el('button', { class: 'kalkKarte', style: 'padding:.1rem 0;border:0', 'aria-expanded': String(!!offen[j.id]), onclick: function () { offen[j.id] = !offen[j.id]; listeZeichnen(); } }, [
      el('div', { class: 'n1', text: j.titel }),
      el('div', { class: 'n2', text: [j.betrieb, j.ort + ', ' + LAND[j.land], j.beginn ? 'ab ' + datum(j.beginn) : ''].filter(Boolean).join(' · ') })
    ]));
    if (j.gehalt) k.appendChild(el('div', { class: 'n2', text: 'Gehalt: ' + j.gehalt }));
    if (!offen[j.id]) return k;
    k.appendChild(el('div', { class: 'bText', style: 'white-space:pre-wrap;margin:.5rem 0', text: j.text }));
    k.appendChild(el('div', { class: 'n2', text: 'Online seit ' + datum(j.created_at) + ' · läuft bis ' + datum(j.aktiv_bis) }));
    var acts = el('div', { class: 'nzActs' });
    var betreff = (j.art === 'angebot' ? 'Bewerbung: ' : 'Ihr Stellengesuch: ') + j.titel + ' (Netcook)';
    if (!eigen && window.NETCOOK_CHAT) { var ck = window.NETCOOK_CHAT.knopf(j.autor, 'Nachricht'); if (ck) acts.appendChild(ck); }
    if (j.kontakt_whatsapp) acts.appendChild(el('a', { class: 'nzBtn', href: 'https://wa.me/' + j.kontakt_whatsapp.replace(/\D/g, '') + '?text=' + encodeURIComponent('Hallo, ich habe Ihre Anzeige auf Netcook gesehen: ' + j.titel), target: '_blank', rel: 'noopener', text: 'WhatsApp' }));
    if (j.kontakt_email) acts.appendChild(el('a', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', href: 'mailto:' + j.kontakt_email + '?subject=' + encodeURIComponent(betreff), text: 'E-Mail' }));
    if (eigen) {
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Um 60 Tage verlängern', onclick: function () {
        var bis = new Date(); bis.setDate(bis.getDate() + 60);
        N.abfrage(function () { return N.sb.from('jobs').update({ aktiv_bis: bis.toISOString().slice(0, 10) }).eq('id', j.id).select().single(); }).then(function (r) {
          if (r.error) { say('Verlängern fehlgeschlagen'); return; } Object.assign(j, r.data); say('Verlängert bis ' + datum(j.aktiv_bis)); listeZeichnen();
        });
      } }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:#9B3B26;border-color:#9B3B26', text: 'Löschen', onclick: function (ev) {
        var b = ev.currentTarget; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen?'; return; }
        N.abfrage(function () { return N.sb.from('jobs').delete().eq('id', j.id); }).then(function (r) {
          if (r.error) { say('Löschen fehlgeschlagen'); return; } daten = daten.filter(function (x) { return x.id !== j.id; }); say('Anzeige gelöscht'); listeZeichnen();
        });
      } }));
    }
    k.appendChild(acts);
    if (!eigen && window.NETCOOK_MELDEN) k.appendChild(window.NETCOOK_MELDEN.knopf('job', j.id));
    return k;
  }

  function formular() {
    var p = (N.profil && N.profil()) || {};
    var f = el('div', { class: 'bForm', style: 'margin-top:1rem' });
    function gruppe(label, feld, hilfe) {
      return el('div', { class: 'bGruppe', style: 'margin-bottom:.7rem' }, [el('label', { for: feld.id, text: label }), feld, hilfe ? el('p', { class: 'subT', style: 'font-size:.8rem;margin:.25rem 0 0', text: hilfe }) : null]);
    }
    function inp(id, ph, wert, typ) { return el('input', { id: id, class: 'bFeld', type: typ || 'text', placeholder: ph || '', value: wert || '' }); }
    var art = auswahl('jArt', { angebot: 'Ich biete eine Stelle', gesuch: 'Ich suche eine Stelle' }, null, filter.art);
    f.appendChild(gruppe('Art der Anzeige', art));
    f.appendChild(gruppe('Position', auswahl('jPos', POS, null, 'koch')));
    f.appendChild(gruppe('Anstellung', auswahl('jAnst', ANST, null, 'vollzeit')));
    f.appendChild(gruppe('Titel', inp('jTitel', 'z. B. Jungkoch (m/w/d) für Haubenrestaurant')));
    f.appendChild(gruppe('Betrieb', inp('jBetrieb', 'optional', p.betrieb || '')));
    f.appendChild(gruppe('Ort', inp('jOrt', 'z. B. Salzburg', p.ort || '')));
    f.appendChild(gruppe('Land', auswahl('jLand', LAND, null, p.land || 'AT')));
    f.appendChild(gruppe('Beginn', inp('jBeginn', '', '', 'date')));
    var gh = gruppe('Gehalt', inp('jGehalt', 'z. B. KV-Mindestgehalt € 2.300 brutto/Monat, Überzahlung möglich'),
      'In Österreich müssen Stelleninserate das kollektivvertragliche Mindestentgelt angeben und ob eine Überzahlung möglich ist.');
    f.appendChild(gh);
    var ta = el('textarea', { id: 'jText', class: 'bFeld', rows: '6', placeholder: 'Aufgaben, Küche, Arbeitszeiten, Unterkunft, Anforderungen …' });
    f.appendChild(gruppe('Beschreibung', ta));
    f.appendChild(gruppe('WhatsApp für Kontakt', inp('jWa', '+43 664 1234567', p.whatsapp || '', 'tel'), 'Mit Ländervorwahl. Wird allen angemeldeten Nutzern angezeigt.'));
    f.appendChild(gruppe('E-Mail für Kontakt', inp('jMail', 'optional', '', 'email')));
    f.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem', text: 'Bitte geschlechtsneutral ausschreiben (m/w/d). Die Anzeige läuft 60 Tage und kann verlängert werden.' }));
    var btn = el('button', { class: 'action dark', text: 'Anzeige veröffentlichen', onclick: function () {
      var row = { art: v('jArt'), position: v('jPos'), anstellung: v('jAnst'), titel: v('jTitel'), betrieb: v('jBetrieb') || null, ort: v('jOrt'), land: v('jLand'),
        beginn: v('jBeginn') || null, gehalt: v('jGehalt') || null, text: v('jText') };
      var wa = v('jWa').replace(/[\s\-\/()]/g, ''); if (wa.indexOf('00') === 0) wa = '+' + wa.slice(2);
      row.kontakt_whatsapp = wa || null; row.kontakt_email = v('jMail') || null;
      if (row.titel.length < 3) { say('Bitte einen Titel eingeben'); return; }
      if (row.ort.length < 2) { say('Bitte den Ort eingeben'); return; }
      if (row.text.length < 10) { say('Bitte eine Beschreibung schreiben (mind. 10 Zeichen)'); return; }
      if (row.art === 'angebot' && row.land === 'AT' && !row.gehalt) { say('In Österreich bitte das Gehalt angeben'); document.getElementById('jGehalt').focus(); return; }
      if (!row.kontakt_whatsapp && !row.kontakt_email) { say('Bitte WhatsApp oder E-Mail für den Kontakt angeben'); return; }
      if (row.kontakt_whatsapp && !/^\+[0-9]{8,15}$/.test(row.kontakt_whatsapp)) { say('WhatsApp-Nummer bitte mit Ländervorwahl, z. B. +43 664 1234567'); return; }
      if (row.kontakt_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.kontakt_email)) { say('E-Mail-Adresse prüfen'); return; }
      btn.disabled = true;
      N.abfrage(function () { return N.sb.from('jobs').insert(row).select().single(); }).then(function (r) {
        btn.disabled = false;
        if (r.error) { say('Veröffentlichen fehlgeschlagen'); return; }
        formOffen = false; filter.art = row.art; offen[r.data.id] = true; say('Anzeige veröffentlicht ✓'); if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('job_neu'); zeichnen(); laden();
      });
    } });
    f.appendChild(btn);
    return f;
  }

  // Einstieg im Netzwerk-Reiter
  var netz = document.getElementById('v-netz');
  if (netz) netz.appendChild(el('div', { class: 'card pad' }, [
    el('h2', { class: 'secT', text: 'Jobbörse' }),
    el('p', { class: 'subT', text: 'Personal finden oder eine neue Stelle suchen.' }),
    el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zur Jobbörse', onclick: function () { window.go('jobs'); } })
  ]));

  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'jobs') { zeichnen(); laden(); } });
  if (N && N.beiAnmeldung) N.beiAnmeldung(function () { if (document.getElementById('v-jobs').classList.contains('on')) { zeichnen(); laden(); } });
  zeichnen();
})();
