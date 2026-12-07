/* NETCOOK · Moderation (nur für Admins)
   Gemeldete Beiträge, Profile, Produkte und Jobanzeigen prüfen.
   Bei jeder Entscheidung bekommen Betroffene und Meldende eine Mitteilung (DSA Art. 16 Abs. 5, Art. 17).
   Rechte prüft die Datenbank (Tabelle admins); die Oberfläche blendet nur aus. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('modRoot');
  if (!root || !N || !N.sb) return;
  var GRUND = { urheberrecht: 'Urheberrecht', unangemessen: 'Unangemessen', spam: 'Werbung / Spam', falsch: 'Fachlich gefährlich/falsch bzw. Pflichtangaben fehlen',
    diskriminierung: 'Diskriminierung', datenschutz: 'Rechte anderer / Datenschutz', betrug: 'Betrug / Fake', sonstiges: 'Sonstiges' };
  var ART = { beitrag: 'Beitrag', profil: 'Profil', produkt: 'Produkt', job: 'Jobanzeige', chat: 'Verhalten im Chat', anfrage: 'Aushilfe-Anfrage' };
  var WIDERSPRUCH = 'Du kannst innerhalb von sechs Monaten per E-Mail an die im Impressum genannte Kontaktstelle widersprechen; wir prüfen den Fall dann erneut. Der Rechtsweg steht dir offen.';
  var istAdmin = false;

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

  var einstieg = el('div', { class: 'card pad', id: 'modEinstieg', hidden: 'hidden' });
  var netz = document.getElementById('v-netz');
  if (netz) netz.appendChild(einstieg);

  function pruefen() {
    einstieg.hidden = true; istAdmin = false;
    if (!N.session()) return;
    N.sb.from('admins').select('nutzer').eq('nutzer', N.session().user.id).maybeSingle().then(function (r) {
      istAdmin = !!(r && r.data); window.NETCOOK_IST_ADMIN = istAdmin;
      if (!istAdmin) return;
      N.sb.from('meldungen').select('id', { count: 'exact', head: true }).then(function (c) {
        clear(einstieg); einstieg.hidden = false;
        einstieg.appendChild(el('h2', { class: 'secT', text: 'Moderation' }));
        einstieg.appendChild(el('p', { class: 'subT', text: (c.count || 0) === 0 ? 'Keine offenen Meldungen.' : (c.count + (c.count === 1 ? ' offene Meldung' : ' offene Meldungen')) }));
        einstieg.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Meldungen ansehen', onclick: function () { window.go('admin'); laden(); } }));
      });
    });
  }

  function schluessel(m) { return m.art === 'beitrag' ? 'beitrag:' + m.beitrag : m.art + ':' + m.ziel; }

  function laden() {
    clear(root);
    root.appendChild(el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'Moderation' }),
      el('p', { class: 'subT', text: 'Beiträge mit 3 oder mehr Meldungen sind für andere bereits ausgeblendet. Prüfe zügig, besonders bei Urheberrecht. Betroffene und Meldende bekommen deine Entscheidung als Mitteilung.' }),
      el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zurück zum Netzwerk', onclick: function () { window.go('netz'); } })
    ]));
    if (!istAdmin) { root.appendChild(el('p', { class: 'subT', text: 'Kein Zugriff.' })); return; }
    if (window.NETCOOK_MESSUNG && window.NETCOOK_MESSUNG.statistik) {
      var stat = el('div', {}), statKarte = el('details', { class: 'card pad' }, [el('summary', { class: 'secT', style: 'cursor:pointer;font-size:1.3rem', text: 'Beta-Statistik' }), stat]);
      statKarte.addEventListener('toggle', function () { if (statKarte.open) window.NETCOOK_MESSUNG.statistik(stat); });
      root.appendChild(statKarte);
    }
    var liste = el('div', {}); root.appendChild(liste);
    liste.appendChild(el('p', { class: 'subT', text: 'Lade …' }));
    N.sb.from('meldungen').select('id,art,beitrag,ziel,melder,grund,notiz,created_at').order('created_at', { ascending: false }).limit(500).then(function (r) {
      clear(liste);
      if (r.error) { liste.appendChild(el('p', { class: 'subT', text: 'Fehler beim Laden.' })); return; }
      if (!r.data.length) { liste.appendChild(el('p', { class: 'subT', text: 'Keine offenen Meldungen.' })); return; }
      var gruppen = {}, ids = { beitrag: [], profil: [], produkt: [], job: [], chat: [], anfrage: [] };
      r.data.forEach(function (m) {
        var k = schluessel(m);
        if (!gruppen[k]) { gruppen[k] = []; ids[m.art].push(m.art === 'beitrag' ? m.beitrag : m.ziel); }
        gruppen[k].push(m);
      });
      var map0 = {};
      function hole(tabelle, spalten, liste2) {
        if (!liste2.length) return Promise.resolve([]);
        return N.sb.from(tabelle).select(spalten).in('id', liste2).then(function (x) { return (x && x.data) || []; });
      }
      Promise.all([
        hole('beitraege', 'id,autor,art,titel,text,zutaten,zubereitung,quelle,bilder,created_at', ids.beitrag),
        hole('profiles', 'id,name,betrieb,ort,bio,kueche,sortiment,sichtbar', ids.profil.concat(ids.chat)),
        hole('produkte', 'id,lieferant,name,notiz,herkunft', ids.produkt),
        hole('jobs', 'id,autor,titel,text,ort,gehalt', ids.job),
        hole('aushilfe_anfragen', 'id,autor,produkt,menge,ort,notiz', ids.anfrage)
      ]).then(function (res) {
        (res[4] || []).forEach(function (x) { map0['anfrage:' + x.id] = { besitzer: x.autor, titel: 'Gesucht: ' + x.produkt, text: [x.menge, x.ort, x.notiz].filter(Boolean).join('\n') }; });
        var map = map0;
        res[0].forEach(function (x) { map['beitrag:' + x.id] = { besitzer: x.autor, titel: x.titel, text: (x.art === 'rezept' ? (x.zutaten || '') + '\n' + (x.zubereitung || '') : (x.text || '')), quelle: x.quelle, bilder: x.bilder || [] }; });
        res[1].forEach(function (x) {
          var eintrag = { besitzer: x.id, titel: x.betrieb || x.name || 'Profil', text: [x.ort, x.kueche, x.sortiment, x.bio].filter(Boolean).join('\n'), sichtbar: x.sichtbar };
          map['profil:' + x.id] = eintrag;
          map['chat:' + x.id] = { besitzer: x.id, titel: eintrag.titel, text: 'Private Nachrichten sind für Netcook nicht lesbar. Entscheide anhand der Schilderung der Meldenden.\n\n' + eintrag.text, sichtbar: x.sichtbar };
        });
        res[2].forEach(function (x) { map['produkt:' + x.id] = { besitzer: x.lieferant, titel: x.name, text: [x.herkunft, x.notiz].filter(Boolean).join('\n') }; });
        res[3].forEach(function (x) { map['job:' + x.id] = { besitzer: x.autor, titel: x.titel, text: [x.ort, x.gehalt ? 'Gehalt: ' + x.gehalt : '', x.text].filter(Boolean).join('\n') }; });
        Object.keys(gruppen).sort(function (a, b) { return gruppen[b].length - gruppen[a].length; }).forEach(function (k) {
          liste.appendChild(karte(k, gruppen[k], map[k]));
        });
      });
    });
  }

  function mitteilen(rows) {
    rows = rows.filter(function (x) { return x.empfaenger; });
    if (!rows.length) return Promise.resolve();
    return N.sb.from('mitteilungen').insert(rows).then(function (r) { if (r.error) say('Mitteilung konnte nicht verschickt werden'); });
  }

  function karte(k, meldungen, ziel) {
    var art = meldungen[0].art, zielId = art === 'beitrag' ? meldungen[0].beitrag : meldungen[0].ziel;
    var gruende = {}; meldungen.forEach(function (m) { gruende[m.grund] = (gruende[m.grund] || 0) + 1; });
    var gruendeText = Object.keys(gruende).map(function (g) { return GRUND[g] || g; }).join(', ');
    var melder = meldungen.map(function (m) { return m.melder; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var c = el('article', { class: 'nz' });
    c.appendChild(el('p', { class: 'eyebrow', style: 'color:#9B3B26', text: ART[art] + ' · ' + meldungen.length + (meldungen.length === 1 ? ' Meldung' : ' Meldungen') + (art === 'beitrag' && meldungen.length >= 3 ? ' · ausgeblendet' : '') }));
    if (!ziel) {
      c.appendChild(el('div', { class: 'n2', text: 'Inhalt existiert nicht mehr.' }));
      c.appendChild(el('button', { class: 'nzBtn', text: 'Meldungen schließen', onclick: function () {
        loescheMeldungen(art, zielId).then(function () { laden(); pruefen(); });
      } }));
      return c;
    }
    c.appendChild(el('div', { class: 'n1', text: ziel.titel }));
    c.appendChild(el('div', { class: 'n2', text: 'Gründe: ' + Object.keys(gruende).map(function (g) { return (GRUND[g] || g) + ' (' + gruende[g] + ')'; }).join(', ') }));
    meldungen.forEach(function (m) { if (m.notiz) c.appendChild(el('div', { class: 'n2', style: 'font-style:italic', text: '„' + m.notiz + '“' })); });
    if (ziel.quelle) c.appendChild(el('div', { class: 'n2', text: 'Quelle: ' + ziel.quelle }));
    c.appendChild(el('div', { class: 'bText', style: 'font-size:.9rem;background:var(--paper2);padding:.6rem;border-radius:8px;margin:.4rem 0;white-space:pre-wrap', text: (ziel.text || '').slice(0, 500) }));
    var begr = el('textarea', { class: 'bFeld', rows: '2', maxlength: '800', placeholder: 'Begründung für die betroffene Person (wird mitgeteilt)', 'aria-label': 'Begründung' });
    begr.value = 'Verstoß gegen die Nutzungsbedingungen: ' + gruendeText + '.';
    c.appendChild(begr);
    var acts = el('div', { class: 'nzActs' });
    var entfernenText = (art === 'profil' || art === 'chat') ? 'Profil ausblenden' : 'Entfernen';
    acts.appendChild(el('button', { class: 'nzBtn', style: 'background:#9B3B26;border-color:#9B3B26', text: entfernenText, onclick: function (ev) {
      var b = ev.currentTarget;
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich? Nochmal tippen'; return; }
      b.disabled = true;
      entfernen(art, zielId, ziel).then(function (ok) {
        if (!ok) { b.disabled = false; say('Entfernen fehlgeschlagen'); return; }
        var grund = begr.value.trim() || ('Verstoß gegen die Nutzungsbedingungen: ' + gruendeText + '.');
        var wasText = (art === 'profil' || art === 'chat') ? 'Dein Profil wurde ausgeblendet' : ('Dein Inhalt „' + ziel.titel + '“ wurde entfernt');
        var rows = [{ empfaenger: ziel.besitzer, titel: wasText, text: grund + '\n\nDie Entscheidung wurde nach einer Meldung von einem Menschen geprüft, nicht automatisiert. ' + WIDERSPRUCH }];
        melder.forEach(function (u) { rows.push({ empfaenger: u, titel: 'Deine Meldung wurde geprüft', text: 'Danke für deine Meldung zu „' + ziel.titel + '“. Wir haben ' + ((art === 'profil' || art === 'chat') ? 'das Profil ausgeblendet' : 'den Inhalt entfernt') + '.' }); });
        return mitteilen(rows).then(function () { return loescheMeldungen(art, zielId); }).then(function () { say('Erledigt – Betroffene und Meldende wurden informiert'); laden(); pruefen(); });
      });
    } }));
    acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Kein Verstoß', onclick: function (ev) {
      ev.currentTarget.disabled = true;
      var rows = melder.map(function (u) { return { empfaenger: u, titel: 'Deine Meldung wurde geprüft', text: 'Danke für deine Meldung zu „' + ziel.titel + '“. Wir haben keinen Verstoß gegen Gesetz oder Nutzungsbedingungen festgestellt; der Inhalt bleibt online. ' + WIDERSPRUCH }; });
      mitteilen(rows).then(function () { return loescheMeldungen(art, zielId); }).then(function () { say('Meldungen verworfen – Meldende wurden informiert'); laden(); pruefen(); });
    } }));
    c.appendChild(acts);
    return c;
  }

  function loescheMeldungen(art, zielId) {
    var q = N.sb.from('meldungen').delete();
    q = art === 'beitrag' ? q.eq('beitrag', zielId) : q.eq('art', art).eq('ziel', zielId);
    return q.then(function () {});
  }

  function entfernen(art, zielId, ziel) {
    if (art === 'beitrag') return N.sb.from('beitraege').delete().eq('id', zielId).then(function (r) {
      if (r.error) return false;
      if (ziel.bilder && ziel.bilder.length) N.sb.storage.from('beitragsbilder').remove(ziel.bilder).then(function () {}, function () {});
      return true;
    });
    if (art === 'profil' || art === 'chat') return N.sb.from('profiles').update({ sichtbar: false }).eq('id', zielId).then(function (r) { return !r.error; });
    if (art === 'produkt') return N.sb.from('produkte').delete().eq('id', zielId).then(function (r) { return !r.error; });
    if (art === 'job') return N.sb.from('jobs').delete().eq('id', zielId).then(function (r) { return !r.error; });
    if (art === 'anfrage') return N.sb.from('aushilfe_anfragen').delete().eq('id', zielId).then(function (r) { return !r.error; });
    return Promise.resolve(false);
  }

  N.beiAnmeldung(pruefen);
  pruefen();
})();
