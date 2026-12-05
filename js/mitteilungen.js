/* NETCOOK · Mitteilungen an Nutzer und Bestätigung der Nutzungsbedingungen
   - Mitteilungen (z. B. Begründung bei entfernten Inhalten, Entscheidung zu einer Meldung) oben auf der Startseite
   - Neue Fassung der Nutzungsbedingungen: einmal bestätigen lassen */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var start = document.getElementById('v-start');
  if (!N || !N.sb || !start) return;
  var box = document.createElement('div');
  box.id = 'mitteilungen';
  start.insertBefore(box, start.firstChild);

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

  var liste = [], agbOffen = false;

  function zeichnen() {
    clear(box);
    if (agbOffen) {
      box.appendChild(el('div', { class: 'card pad mitteilung' }, [
        el('p', { class: 'eyebrow', text: 'Bitte bestätigen' }),
        el('div', { class: 'n1', text: 'Nutzungsbedingungen' }),
        el('p', { class: 'subT', style: 'margin:.3rem 0 .7rem' }, ['Netcook hat jetzt Nutzungsbedingungen. Bitte lies sie kurz und bestätige sie: ', el('a', { href: 'nutzungsbedingungen.html', text: 'Nutzungsbedingungen lesen' }), '.']),
        el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem;margin:0', text: 'Ich akzeptiere', onclick: function (ev) {
          ev.currentTarget.disabled = true; akzeptieren(true);
        } })
      ]));
    }
    liste.forEach(function (m) {
      box.appendChild(el('div', { class: 'card pad mitteilung' }, [
        el('p', { class: 'eyebrow', text: 'Mitteilung von Netcook · ' + new Date(m.created_at).toLocaleDateString('de-AT') }),
        el('div', { class: 'n1', text: m.titel }),
        el('p', { class: 'subT', style: 'white-space:pre-line;margin:.3rem 0 .7rem', text: m.text }),
        el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem;margin:0', text: 'Gelesen', onclick: function () {
          N.abfrage(function () { return N.sb.from('mitteilungen').update({ gelesen: true }).eq('id', m.id); }).then(function (r) {
            if (r.error) { say('Fehlgeschlagen'); return; }
            liste = liste.filter(function (x) { return x.id !== m.id; }); zeichnen();
          });
        } })
      ]));
    });
  }

  function akzeptieren(sichtbar) {
    N.sb.auth.updateUser({ data: { agb_version: N.agbVersion, agb_akzeptiert_am: new Date().toISOString() } }).then(function (r) {
      if (r.error) { if (sichtbar) { say('Speichern fehlgeschlagen'); zeichnen(); } return; }
      try { localStorage.setItem('netcook_agb', N.agbVersion); } catch (e) {}
      agbOffen = false; zeichnen(); if (sichtbar) say('Danke!');
    });
  }

  function pruefen(session) {
    if (!session) { liste = []; agbOffen = false; zeichnen(); return; }
    var meta = (session.user && session.user.user_metadata) || {};
    if (meta.agb_version !== N.agbVersion) {
      var lokal = null; try { lokal = localStorage.getItem('netcook_agb'); } catch (e) {}
      if (lokal === N.agbVersion) akzeptieren(false); // beim Anmelden schon angehakt
      else agbOffen = true;
    } else agbOffen = false;
    N.abfrage(function () { return N.sb.from('mitteilungen').select('*').eq('empfaenger', session.user.id).eq('gelesen', false).order('created_at', { ascending: false }).limit(20); }).then(function (r) {
      liste = (r && !r.error && r.data) || []; zeichnen();
    }, function () { zeichnen(); });
  }

  if (N.beiAnmeldung) N.beiAnmeldung(pruefen);
})();
