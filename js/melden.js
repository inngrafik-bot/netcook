/* NETCOOK · Melden von Profilen, Produkten und Jobanzeigen (DSA Art. 16)
   window.NETCOOK_MELDEN.knopf(art, zielId) liefert einen „Melden“-Knopf mit Formular. */
(function () {
  'use strict';
  var GRUENDE = {
    chat: [['unangemessen', 'Belästigung oder Beleidigung'], ['spam', 'Werbung / Spam'], ['betrug', 'Betrug'], ['sonstiges', 'Sonstiges']],
    profil: [['unangemessen', 'Beleidigend oder unangemessen'], ['betrug', 'Fake-Profil oder Betrug'], ['datenschutz', 'Verletzt Rechte anderer (Daten, Fotos)'], ['spam', 'Werbung / Spam'], ['sonstiges', 'Sonstiges']],
    produkt: [['falsch', 'Irreführende oder gefährliche Angaben'], ['betrug', 'Betrug'], ['spam', 'Werbung / Spam'], ['urheberrecht', 'Urheberrecht / Marke'], ['sonstiges', 'Sonstiges']],
    anfrage: [['spam', 'Werbung / Spam'], ['unangemessen', 'Unangemessen'], ['betrug', 'Betrug'], ['sonstiges', 'Sonstiges']],
    job: [['diskriminierung', 'Diskriminierend (z. B. nicht geschlechtsneutral)'], ['falsch', 'Pflichtangaben fehlen oder falsch (z. B. Gehalt)'], ['betrug', 'Unseriös oder Betrug'], ['spam', 'Werbung / Spam'], ['sonstiges', 'Sonstiges']]
  };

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
  function say(m) { if (typeof window.toast === 'function') window.toast(m); }

  function knopf(art, zielId) {
    var N = window.NETCOOK;
    var box = el('div', { class: 'meldeBox' });
    var auf = el('button', { class: 'meldeLink', type: 'button', text: 'Regelverstoß an Netcook melden', 'aria-expanded': 'false' });
    var form = el('div', { class: 'meldeForm', hidden: 'hidden' });
    auf.addEventListener('click', function (ev) {
      ev.stopPropagation();
      form.hidden = !form.hidden; auf.setAttribute('aria-expanded', String(!form.hidden));
    });
    var mehr = el('button', { class: 'mehrBtn', type: 'button', 'aria-label': 'Weitere Optionen', 'aria-expanded': 'false', text: '···' });
    var menue = el('div', { class: 'mehrMenue', hidden: 'hidden' });
    mehr.addEventListener('click', function (ev) {
      ev.stopPropagation();
      menue.hidden = !menue.hidden; mehr.setAttribute('aria-expanded', String(!menue.hidden));
    });
    var sel = el('select', { class: 'bFeld', 'aria-label': 'Grund der Meldung' });
    (GRUENDE[art] || GRUENDE.profil).forEach(function (g) { sel.appendChild(el('option', { value: g[0], text: g[1] })); });
    var ta = el('textarea', { class: 'bFeld', rows: '3', maxlength: '500', placeholder: 'Was genau ist das Problem? (hilft bei der Prüfung)', 'aria-label': 'Begründung' });
    var senden = el('button', { class: 'nzBtn', type: 'button', text: 'Meldung senden' });
    senden.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!N || !N.session()) { say('Zum Melden bitte anmelden'); return; }
      senden.disabled = true;
      N.abfrage(function () { return N.sb.from('meldungen').insert({ art: art, ziel: zielId, grund: sel.value, notiz: ta.value.trim().slice(0, 500) }); }).then(function (r) {
        senden.disabled = false;
        if (r.error) {
          if (r.error.code === '23505') { say('Du hast das bereits gemeldet'); form.hidden = true; return; }
          say('Meldung fehlgeschlagen'); return;
        }
        form.hidden = true; auf.textContent = 'Gemeldet'; auf.disabled = true; if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('meldung');
        say('Danke, die Meldung ist eingegangen. Du bekommst eine Mitteilung, sobald wir entschieden haben.');
      });
    });
    form.appendChild(sel); form.appendChild(ta); form.appendChild(senden);
    form.addEventListener('click', function (ev) { ev.stopPropagation(); });
    menue.appendChild(auf); menue.appendChild(form);
    box.appendChild(mehr); box.appendChild(menue);
    return box;
  }
  // Nur das „···“-Menü mit einem eigenen Eintrag (z. B. für Beiträge mit eigenem Meldeformular)
  function mehrMenue(text, aktion) {
    var box = el('div', { class: 'meldeBox' });
    var mehr = el('button', { class: 'mehrBtn', type: 'button', 'aria-label': 'Weitere Optionen', 'aria-expanded': 'false', text: '···' });
    var menue = el('div', { class: 'mehrMenue', hidden: 'hidden' }, [el('button', { class: 'meldeLink', type: 'button', text: text, onclick: function (ev) { ev.stopPropagation(); aktion(); } })]);
    mehr.addEventListener('click', function (ev) { ev.stopPropagation(); menue.hidden = !menue.hidden; mehr.setAttribute('aria-expanded', String(!menue.hidden)); });
    box.appendChild(mehr); box.appendChild(menue);
    return box;
  }
  window.NETCOOK_MELDEN = { knopf: knopf, mehrMenue: mehrMenue };
})();
