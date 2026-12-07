/* NETCOOK · Aushelfen unter Kolleg:innen
   Im Einkauf („Wer hat es?“) können Mitglieder fragen, wer mit einem Produkt aushelfen kann,
   z. B. wenn kurzfristig etwas ausgeht. Antworten laufen über den Chat. Anfragen laufen nach 7 Tagen ab. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('produktRoot');
  if (!N || !N.sb || !root) return;

  var anfragen = [], namen = {}, formOffen = false, vorschlag = '';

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
  function ich() { var s = N.session(); return s ? s.user.id : null; }
  function wer(id) { var p = namen[id]; return p ? (p.rolle === 'lieferant' ? (p.betrieb || p.name) : [p.name, p.betrieb].filter(Boolean).join(', ')) || 'Mitglied' : 'Mitglied'; }
  function wann(iso) {
    var min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 60) return 'vor ' + Math.max(1, min) + ' min';
    if (min < 1440) return 'vor ' + Math.round(min / 60) + ' Std.';
    return new Date(iso).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' });
  }
  function heute() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  var box = el('div', { class: 'card pad', id: 'aushelfenBox' });
  root.insertBefore(box, root.children[1] || null);

  function laden() {
    if (!ich()) { anfragen = []; zeichnen(); return; }
    try {
      N.abfrage(function () { return N.sb.from('aushilfe_anfragen').select('*').gte('aktiv_bis', heute()).eq('erledigt', false).order('created_at', { ascending: false }).limit(30); }).then(function (r) {
        if (!r || r.error) return;
        anfragen = r.data || [];
        var ids = anfragen.map(function (a) { return a.autor; }).filter(function (id, i, x) { return x.indexOf(id) === i && !namen[id]; });
        if (!ids.length) { zeichnen(); return; }
        N.sb.from('profiles').select('id,name,betrieb,rolle,ort').in('id', ids).then(function (p) {
          ((p && p.data) || []).forEach(function (x) { namen[x.id] = x; }); zeichnen();
        }, zeichnen);
      }, function () {});
    } catch (e) {}
  }

  function zeichnen() {
    clear(box);
    if (!ich()) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(el('h2', { class: 'secT', text: 'Kolleg:innen fragen' }));
    box.appendChild(el('p', { class: 'subT', text: 'Dir ist etwas ausgegangen? Frag die Mitglieder, wer kurzfristig aushelfen kann. Antworten kommen per Chat.' }));
    box.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: formOffen ? 'Abbrechen' : 'Ich brauche etwas', onclick: function () { formOffen = !formOffen; if (!formOffen) vorschlag = ''; zeichnen(); } }));
    if (formOffen) box.appendChild(formular());
    if (!anfragen.length) { box.appendChild(el('p', { class: 'subT', style: 'margin-top:.8rem;font-size:.9rem', text: 'Gerade sucht niemand etwas.' })); return; }
    var liste = el('div', { style: 'margin-top:.6rem' });
    anfragen.forEach(function (a) { liste.appendChild(karte(a)); });
    box.appendChild(liste);
  }

  function karte(a) {
    var eigen = a.autor === ich();
    var details = [a.menge, a.ort ? 'in ' + a.ort : '', a.gebraucht_bis ? 'bis ' + new Date(a.gebraucht_bis + 'T12:00:00').toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' }) : ''].filter(Boolean).join(' · ');
    var k = el('article', { class: 'nz aushilfe' }, [
      el('p', { class: 'eyebrow', text: 'Gesucht · ' + wann(a.created_at) }),
      el('div', { class: 'n1', text: a.produkt }),
      details ? el('div', { class: 'n2', text: details }) : null,
      a.notiz ? el('div', { class: 'n2', style: 'font-style:italic', text: a.notiz }) : null,
      el('div', { class: 'n2', text: eigen ? 'Deine Anfrage' : 'von ' + wer(a.autor) })
    ]);
    var acts = el('div', { class: 'nzActs' });
    if (eigen) {
      acts.appendChild(el('button', { class: 'nzBtn', text: 'Erledigt', onclick: function () {
        N.abfrage(function () { return N.sb.from('aushilfe_anfragen').update({ erledigt: true }).eq('id', a.id); }).then(function (r) {
          if (r.error) { say('Fehlgeschlagen'); return; } say('Super, erledigt!'); laden();
        });
      } }));
      acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:#9B3B26;border-color:#9B3B26', text: 'Löschen', onclick: function (ev) {
        var b = ev.currentTarget; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen?'; return; }
        N.abfrage(function () { return N.sb.from('aushilfe_anfragen').delete().eq('id', a.id); }).then(function (r) { if (r.error) { say('Fehlgeschlagen'); return; } laden(); });
      } }));
    } else if (window.NETCOOK_CHAT) {
      acts.appendChild(el('button', { class: 'nzBtn', text: 'Ich kann aushelfen', onclick: function () {
        if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('aushelfen');
        window.NETCOOK_CHAT.mit(a.autor, 'Hallo, ich habe deine Anfrage auf Netcook gesehen: Ich kann mit „' + a.produkt + '“ aushelfen. ');
      } }));
    }
    k.appendChild(acts);
    if (!eigen && window.NETCOOK_MELDEN) k.appendChild(window.NETCOOK_MELDEN.knopf('anfrage', a.id));
    return k;
  }

  function formular() {
    var f = el('div', { class: 'bForm', style: 'margin-top:.8rem' });
    var p = (N.profil && N.profil()) || {};
    function feld(label, id, attrs) {
      var i = el('input', Object.assign({ id: id, class: 'bFeld', type: 'text' }, attrs || {}));
      return el('div', { class: 'bGruppe', style: 'margin-bottom:.6rem' }, [el('label', { for: id, text: label }), i]);
    }
    f.appendChild(feld('Was brauchst du?', 'aProdukt', { maxlength: '80', placeholder: 'z. B. Crème fraîche, Bärlauch, Kalbsfond', value: vorschlag }));
    f.appendChild(feld('Wie viel? (optional)', 'aMenge', { maxlength: '60', placeholder: 'z. B. 2 kg, 1 Kiste' }));
    f.appendChild(feld('Wo? (optional)', 'aOrt', { maxlength: '80', placeholder: 'Ort oder Umgebung', value: p.ort || '' }));
    f.appendChild(feld('Gebraucht bis (optional)', 'aBis', { type: 'date', min: heute() }));
    f.appendChild(feld('Notiz (optional)', 'aNotiz', { maxlength: '400', placeholder: 'z. B. Abholung möglich, Bio bevorzugt' }));
    var btn = el('button', { class: 'action dark', text: 'Anfrage veröffentlichen', onclick: function () {
      function v(id) { var x = document.getElementById(id); return x ? x.value.trim() : ''; }
      var row = { produkt: v('aProdukt'), menge: v('aMenge') || null, ort: v('aOrt') || null, gebraucht_bis: v('aBis') || null, notiz: v('aNotiz') || null };
      if (row.produkt.length < 2) { say('Bitte angeben, was du brauchst'); return; }
      btn.disabled = true;
      N.abfrage(function () { return N.sb.from('aushilfe_anfragen').insert(row); }).then(function (r) {
        btn.disabled = false;
        if (r.error) { say('Veröffentlichen fehlgeschlagen'); return; }
        formOffen = false; vorschlag = ''; say('Anfrage ist online – Antworten kommen per Chat');
        if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('anfrage_neu');
        laden();
      });
    } });
    f.appendChild(btn);
    f.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem', text: 'Alle angemeldeten Mitglieder sehen die Anfrage 7 Tage lang. Preis und Übergabe klärt ihr direkt miteinander.' }));
    return f;
  }

  window.NETCOOK_AUSHELFEN = {
    fragen: function (produkt) {
      vorschlag = (produkt || '').slice(0, 80); formOffen = true; zeichnen();
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(function () { var x = document.getElementById('aProdukt'); if (x) x.focus(); }, 300);
    }
  };
  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'shop') laden(); });
  if (N.beiAnmeldung) N.beiAnmeldung(laden);
  zeichnen();
})();
