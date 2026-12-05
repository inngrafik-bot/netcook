/* NETCOOK · Moderation (nur für Admins)
   Gemeldete Beiträge sehen, entfernen oder Meldungen verwerfen.
   Rechte prüft die Datenbank (Tabelle admins); die Oberfläche blendet nur aus. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('modRoot');
  if (!root || !N || !N.sb) return;
  var GRUND = { urheberrecht: 'Urheberrecht', unangemessen: 'Unangemessen', spam: 'Werbung / Spam', falsch: 'Fachlich gefährlich/falsch', sonstiges: 'Sonstiges' };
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

  // Einstieg im Konto-Bereich
  var einstieg = el('div', { class: 'card pad', id: 'modEinstieg', hidden: 'hidden' });
  var netz = document.getElementById('v-netz');
  if (netz) netz.appendChild(einstieg);

  function pruefen() {
    einstieg.hidden = true; istAdmin = false;
    if (!N.session()) return;
    N.sb.from('admins').select('nutzer').eq('nutzer', N.session().user.id).maybeSingle().then(function (r) {
      istAdmin = !!(r && r.data);
      if (!istAdmin) return;
      N.sb.from('meldungen').select('id', { count: 'exact', head: true }).then(function (c) {
        clear(einstieg); einstieg.hidden = false;
        einstieg.appendChild(el('h2', { class: 'secT', text: 'Moderation' }));
        einstieg.appendChild(el('p', { class: 'subT', text: (c.count || 0) === 0 ? 'Keine offenen Meldungen.' : (c.count + (c.count === 1 ? ' offene Meldung' : ' offene Meldungen')) }));
        einstieg.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Meldungen ansehen', onclick: function () { window.go('admin'); laden(); } }));
      });
    });
  }

  function laden() {
    clear(root);
    root.appendChild(el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'Moderation' }),
      el('p', { class: 'subT', text: 'Beiträge mit 3 oder mehr Meldungen sind für andere bereits ausgeblendet. Entferne Verstöße zügig, besonders bei Urheberrecht.' }),
      el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zurück zum Netzwerk', onclick: function () { window.go('netz'); } })
    ]));
    if (!istAdmin) { root.appendChild(el('p', { class: 'subT', text: 'Kein Zugriff.' })); return; }
    var liste = el('div', {}); root.appendChild(liste);
    liste.appendChild(el('p', { class: 'subT', text: 'Lade …' }));
    N.sb.from('meldungen').select('id,beitrag,grund,created_at').order('created_at', { ascending: false }).limit(500).then(function (r) {
      clear(liste);
      if (r.error) { liste.appendChild(el('p', { class: 'subT', text: 'Fehler beim Laden.' })); return; }
      if (!r.data.length) { liste.appendChild(el('p', { class: 'subT', text: 'Keine offenen Meldungen. 👍' })); return; }
      var gruppen = {};
      r.data.forEach(function (m) { (gruppen[m.beitrag] = gruppen[m.beitrag] || []).push(m); });
      var ids = Object.keys(gruppen);
      N.sb.from('beitraege').select('id,autor,art,titel,text,zutaten,zubereitung,quelle,bilder,created_at,profiles(name,betrieb)').in('id', ids).then(function (b) {
        var map = {}; (b.data || []).forEach(function (x) { map[x.id] = x; });
        ids.sort(function (x, y) { return gruppen[y].length - gruppen[x].length; }).forEach(function (id) {
          liste.appendChild(karte(map[id], gruppen[id], id));
        });
      });
    });
  }

  function karte(b, meldungen, id) {
    var gruende = {}; meldungen.forEach(function (m) { gruende[m.grund] = (gruende[m.grund] || 0) + 1; });
    var k = el('article', { class: 'nz' });
    k.appendChild(el('p', { class: 'eyebrow', style: 'color:#9B3B26', text: meldungen.length + (meldungen.length === 1 ? ' Meldung' : ' Meldungen') + (meldungen.length >= 3 ? ' · ausgeblendet' : '') }));
    if (!b) { k.appendChild(el('div', { class: 'n2', text: 'Beitrag existiert nicht mehr.' })); return k; }
    var p = b.profiles || {};
    k.appendChild(el('div', { class: 'n1', text: b.titel }));
    k.appendChild(el('div', { class: 'n2', text: (p.name || p.betrieb || 'Unbekannt') + ' · ' + new Date(b.created_at).toLocaleDateString('de-AT') }));
    k.appendChild(el('div', { class: 'n2', text: 'Gründe: ' + Object.keys(gruende).map(function (g) { return (GRUND[g] || g) + ' (' + gruende[g] + ')'; }).join(', ') }));
    if (b.quelle) k.appendChild(el('div', { class: 'n2', text: 'Quelle: ' + b.quelle }));
    var auszug = (b.art === 'rezept' ? (b.zutaten || '') + '\n' + (b.zubereitung || '') : (b.text || '')).slice(0, 400);
    k.appendChild(el('div', { class: 'bText', style: 'font-size:.9rem;background:var(--paper2);padding:.6rem;border-radius:8px;margin:.4rem 0', text: auszug }));
    var acts = el('div', { class: 'nzActs' });
    acts.appendChild(el('button', { class: 'nzBtn', style: 'background:#9B3B26;border-color:#9B3B26', text: 'Beitrag entfernen', onclick: function () {
      if (k.dataset.sicher !== '1') { k.dataset.sicher = '1'; say('Nochmal tippen zum endgültigen Entfernen'); return; }
      var bilder = b.bilder || [];
      N.sb.from('beitraege').delete().eq('id', id).then(function (r) {
        if (r.error) { say('Entfernen fehlgeschlagen'); return; }
        if (bilder.length) N.sb.storage.from('beitragsbilder').remove(bilder).then(function () {}, function () {});
        say('Beitrag entfernt'); laden(); pruefen();
      });
    } }));
    acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Meldungen verwerfen', onclick: function () {
      N.sb.from('meldungen').delete().eq('beitrag', id).then(function (r) {
        if (r.error) { say('Fehlgeschlagen'); return; }
        say('Meldungen verworfen – Beitrag wieder sichtbar'); laden(); pruefen();
      });
    } }));
    k.appendChild(acts);
    return k;
  }

  N.beiAnmeldung(pruefen);
  pruefen();
})();
