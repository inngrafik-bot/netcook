/* NETCOOK · Startseite: Zahlen aus dem Netzwerk und neueste Beiträge
   Nur für angemeldete Nutzer (die Daten sind nicht öffentlich). Texte per textContent. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var zahlen = document.getElementById('startZahlen');
  var neuBox = document.getElementById('startNeu');
  var neuListe = document.getElementById('startNeuListe');
  if (!zahlen || !N || !N.sb) return;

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

  function anzahl(tabelle, filter) {
    return N.abfrage(function () {
      var q = N.sb.from(tabelle).select('id', { count: 'exact', head: true });
      Object.keys(filter || {}).forEach(function (k) { q = q.eq(k, filter[k]); });
      return q;
    }).then(function (r) { return r.error ? null : r.count; });
  }

  function laden() {
    clear(zahlen); clear(neuListe); neuBox.hidden = true;
    if (!N.session()) return;
    Promise.all([
      anzahl('profiles', { sichtbar: true, rolle: 'koch' }),
      anzahl('profiles', { sichtbar: true, rolle: 'lieferant' }),
      anzahl('beitraege', { entwurf: false })
    ]).then(function (w) {
      clear(zahlen);
      [[w[0], 'Köche', 'netz'], [w[1], 'Lieferanten', 'netz'], [w[2], 'Rezepte & Ideen', 'rezepte']].forEach(function (z) {
        if (z[0] == null) return;
        zahlen.appendChild(el('button', { class: 'startZahl', type: 'button', onclick: function () { window.go(z[2]); } }, [
          el('span', { class: 'startWert', text: String(z[0]) }), el('span', { class: 'startName', text: z[1] })
        ]));
      });
    });
    N.abfrage(function () {
      return N.sb.from('beitraege').select('id,art,titel,created_at,redaktion,profiles(name,betrieb,rolle)').eq('entwurf', false).order('created_at', { ascending: false }).limit(3);
    }).then(function (r) {
      if (r.error || !r.data || !r.data.length) return;
      clear(neuListe);
      var ul = el('ul', { class: 'links' });
      r.data.forEach(function (b) {
        var p = b.profiles, wer = b.redaktion ? 'Netcook Küche' : (p ? (p.rolle === 'lieferant' ? (p.betrieb || p.name) : p.name) : '');
        ul.appendChild(el('li', {}, [el('button', { type: 'button', onclick: function () { window.go('rezepte'); } }, [
          el('span', { class: 'lt' }, [b.titel, el('span', { class: 'ls', text: (b.art === 'rezept' ? 'Rezept' : 'Idee') + (wer ? ' · ' + wer : '') })])
        ])]));
      });
      neuListe.appendChild(ul);
      neuBox.hidden = false;
    });
  }

  N.beiAnmeldung(laden);
  laden();
})();
