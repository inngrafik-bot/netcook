/* NETCOOK · Nachrichten zwischen Köchen und Lieferanten (1:1-Chat)
   - Liste der Unterhaltungen, ungelesene Nachrichten als Zahl am Briefsymbol oben
   - Neue Nachrichten kommen in Echtzeit (Supabase Realtime), sonst alle 30 Sekunden
   - Blockieren und Melden im „···“-Menü der Unterhaltung
   Nur die beiden Beteiligten können eine Unterhaltung lesen (prüft die Datenbank). */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('chatRoot');
  if (!N || !N.sb || !root) return;

  var unterhaltungen = [], namen = {}, offen = null, nachrichten = [], kanal = null, timer = null, vorlage = '';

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
  function partner(u) { return u.a === ich() ? u.b : u.a; }
  function meinGelesen(u) { return u.a === ich() ? u.a_gelesen : u.b_gelesen; }
  function ichBlockiere(u) { return u.a === ich() ? u.a_blockiert : u.b_blockiert; }
  function blockiertMich(u) { return u.a === ich() ? u.b_blockiert : u.a_blockiert; }
  function ungelesen(u) { return !!u.letzte_nachricht && new Date(u.letzte_nachricht) > new Date(meinGelesen(u)); }
  function name(id) { var p = namen[id]; return p ? (p.rolle === 'lieferant' ? (p.betrieb || p.name) : (p.name || p.betrieb)) || 'Netcook-Mitglied' : 'Netcook-Mitglied'; }
  function zeit(iso) {
    if (!iso) return '';
    var d = new Date(iso), h = new Date();
    return d.toDateString() === h.toDateString() ? d.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' });
  }

  /* ---------- Briefsymbol in der Kopfzeile ---------- */
  var kopf = document.querySelector('.head');
  var zoom = document.getElementById('zoom');
  var knopf = el('button', { class: 'tool chatKnopf', id: 'chatKnopf', 'aria-label': 'Nachrichten', hidden: 'hidden', onclick: function () { offen = null; window.go('chat'); } });
  knopf.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z"/></svg>';
  var zahl = el('span', { class: 'chatZahl', hidden: 'hidden' });
  knopf.appendChild(zahl);
  if (kopf) { var gruppe = el('div', { class: 'kopfKnoepfe' }); if (zoom) { zoom.parentNode.insertBefore(gruppe, zoom); gruppe.appendChild(knopf); gruppe.appendChild(zoom); } else kopf.appendChild(knopf); }

  function zahlAnzeigen() {
    var n = unterhaltungen.filter(ungelesen).length;
    zahl.hidden = n === 0; zahl.textContent = n > 9 ? '9+' : String(n);
    knopf.setAttribute('aria-label', n ? 'Nachrichten, ' + n + ' ungelesen' : 'Nachrichten');
  }

  /* ---------- Laden ---------- */
  function laden() {
    if (!ich()) { unterhaltungen = []; zahlAnzeigen(); return Promise.resolve(); }
    try { return ladenIntern(); } catch (e) { return Promise.resolve(); }
  }
  function ladenIntern() {
    return N.abfrage(function () { return N.sb.from('unterhaltungen').select('*').order('letzte_nachricht', { ascending: false, nullsFirst: false }).limit(200); }).then(function (r) {
      if (r.error) return;
      unterhaltungen = r.data || [];
      var ids = unterhaltungen.map(partner).filter(function (id) { return !namen[id]; });
      zahlAnzeigen();
      if (!ids.length) return;
      return N.sb.from('profiles').select('id,name,betrieb,rolle,ort').in('id', ids).then(function (p) {
        (p.data || []).forEach(function (x) { namen[x.id] = x; });
      });
    }).catch(function () {});
  }

  /* ---------- Ansichten ---------- */
  function zeichnen() {
    clear(root);
    if (!ich()) {
      root.appendChild(el('div', { class: 'card pad' }, [el('h1', { class: 'secT', text: 'Nachrichten' }), el('p', { class: 'subT', text: 'Bitte melde dich an, um Nachrichten zu schreiben.' }),
        el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Anmelden', onclick: function () { N.zumKonto(); } })]));
      return;
    }
    if (offen) { verlauf(); return; }
    var box = el('div', { class: 'card pad' }, [el('h1', { class: 'secT', text: 'Nachrichten' })]);
    root.appendChild(box);
    if (!unterhaltungen.filter(function (u) { return u.letzte_nachricht; }).length) {
      box.appendChild(el('p', { class: 'subT', text: 'Noch keine Nachrichten. Im Netzwerk oder im Einkauf kannst du Köchen und Lieferanten direkt schreiben.' }));
      box.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zum Netzwerk', onclick: function () { window.go('netz'); } }));
      return;
    }
    unterhaltungen.filter(function (u) { return u.letzte_nachricht; }).forEach(function (u) {
      var p = partner(u), neu = ungelesen(u);
      box.appendChild(el('button', { class: 'chatZeile' + (neu ? ' neu' : ''), onclick: function () { oeffnen(u.id); } }, [
        el('span', { class: 'chatAvatar', 'aria-hidden': 'true', text: name(p).slice(0, 1).toUpperCase() }),
        el('span', { class: 'chatMitte' }, [el('b', { text: name(p) }), el('span', { class: 'chatVorschau', text: (ichBlockiere(u) ? 'Blockiert · ' : '') + (u.letzter_text || '') })]),
        el('span', { class: 'chatZeit' }, [zeit(u.letzte_nachricht), neu ? el('span', { class: 'chatPunkt', 'aria-label': 'ungelesen' }) : null])
      ]));
    });
  }

  var liste = null;
  function verlauf() {
    var u = unterhaltungen.filter(function (x) { return x.id === offen; })[0];
    if (!u) { offen = null; zeichnen(); return; }
    var p = partner(u);
    var kopfzeile = el('div', { class: 'chatKopf' }, [
      el('button', { class: 'linkBtn', style: 'padding:0', text: '← Alle', onclick: function () { offen = null; zeichnen(); } }),
      el('div', { class: 'chatTitel' }, [el('b', { text: name(p) }), namen[p] && namen[p].ort ? el('span', { text: namen[p].ort }) : null]),
      menue(u, p)
    ]);
    root.appendChild(el('div', { class: 'card pad chatKarte' }, [kopfzeile, liste = el('div', { class: 'chatVerlauf', role: 'log', 'aria-live': 'polite' }), eingabe(u)]));
    verlaufZeichnen();
  }
  function verlaufZeichnen() {
    if (!liste) return;
    clear(liste);
    if (!nachrichten.length) liste.appendChild(el('p', { class: 'subT', style: 'text-align:center', text: 'Schreib die erste Nachricht.' }));
    var tag = '';
    nachrichten.forEach(function (m) {
      var t = new Date(m.created_at).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'long' });
      if (t !== tag) { tag = t; liste.appendChild(el('div', { class: 'chatTag', text: t })); }
      liste.appendChild(el('div', { class: 'blase ' + (m.absender === ich() ? 'mein' : 'dein') }, [
        el('span', { text: m.text }), el('span', { class: 'blaseZeit', text: new Date(m.created_at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) })
      ]));
    });
    liste.scrollTop = liste.scrollHeight;
  }
  function eingabe(u) {
    if (ichBlockiere(u)) return el('p', { class: 'subT', style: 'margin:.6rem 0 0', text: 'Du hast diese Person blockiert. Über „···“ kannst du die Blockierung aufheben.' });
    if (blockiertMich(u)) return el('p', { class: 'subT', style: 'margin:.6rem 0 0', text: 'Du kannst dieser Person keine Nachrichten mehr schicken.' });
    var ta = el('textarea', { class: 'chatEingabe', rows: '1', maxlength: '2000', placeholder: 'Nachricht', 'aria-label': 'Nachricht schreiben' });
    var senden = el('button', { class: 'chatSenden', 'aria-label': 'Senden', type: 'button' });
    senden.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg>';
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
    if (vorlage) { ta.value = vorlage; vorlage = ''; setTimeout(function () { try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} }, 150); }
    function schicken() {
      var t = ta.value.trim(); if (!t) return;
      senden.disabled = true;
      N.abfrage(function () { return N.sb.from('nachrichten').insert({ unterhaltung: u.id, text: t.slice(0, 2000) }).select().single(); }).then(function (r) {
        senden.disabled = false;
        if (r.error) { say('Senden fehlgeschlagen'); return; }
        ta.value = ''; ta.style.height = 'auto';
        if (!nachrichten.some(function (m) { return m.id === r.data.id; })) nachrichten.push(r.data);
        u.letzte_nachricht = r.data.created_at; u.letzter_text = r.data.text.slice(0, 120);
        if (u.a === ich()) u.a_gelesen = r.data.created_at; else u.b_gelesen = r.data.created_at;
        verlaufZeichnen();
        if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('nachricht');
      });
    }
    senden.addEventListener('click', schicken);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 700px)').matches) { e.preventDefault(); schicken(); } });
    return el('div', { class: 'chatFuss' }, [ta, senden]);
  }
  function menue(u, p) {
    var box = el('div', { class: 'meldeBox', style: 'margin:0' });
    var mehr = el('button', { class: 'mehrBtn', type: 'button', 'aria-label': 'Weitere Optionen', 'aria-expanded': 'false', text: '···' });
    var m = el('div', { class: 'mehrMenue chatMenue', hidden: 'hidden' });
    mehr.addEventListener('click', function () { m.hidden = !m.hidden; mehr.setAttribute('aria-expanded', String(!m.hidden)); });
    m.appendChild(el('button', { class: 'meldeLink', type: 'button', text: ichBlockiere(u) ? 'Blockierung aufheben' : 'Person blockieren', onclick: function () {
      var feld = u.a === ich() ? 'a_blockiert' : 'b_blockiert', wert = !ichBlockiere(u), upd = {}; upd[feld] = wert;
      N.abfrage(function () { return N.sb.from('unterhaltungen').update(upd).eq('id', u.id); }).then(function (r) {
        if (r.error) { say('Fehlgeschlagen'); return; }
        u[feld] = wert; say(wert ? 'Blockiert – ihr könnt euch nicht mehr schreiben' : 'Blockierung aufgehoben'); zeichnen();
      });
    } }));
    if (window.NETCOOK_MELDEN) {
      var k = window.NETCOOK_MELDEN.knopf('chat', p);
      var innen = k.querySelector('.mehrMenue');   // nur den Melde-Eintrag übernehmen, ohne zweites „···“
      if (innen) { innen.hidden = false; innen.classList.remove('mehrMenue'); m.appendChild(innen); }
      m.appendChild(el('p', { class: 'subT', style: 'font-size:.78rem;margin:.3rem 0 0', text: 'Netcook kann private Nachrichten nicht lesen. Beschreibe bei einer Meldung bitte, was passiert ist.' }));
    }
    box.appendChild(mehr); box.appendChild(m);
    return box;
  }

  function oeffnen(id) {
    offen = id; nachrichten = [];
    if (document.body.getAttribute('data-ansicht') !== 'chat') window.go('chat'); else zeichnen();
    N.abfrage(function () { return N.sb.from('nachrichten').select('*').eq('unterhaltung', id).order('created_at', { ascending: true }).limit(500); }).then(function (r) {
      if (offen !== id) return;
      nachrichten = (r && r.data) || []; verlaufZeichnen(); gelesen(id);
    });
  }
  function gelesen(id) {
    var u = unterhaltungen.filter(function (x) { return x.id === id; })[0]; if (!u) return;
    var feld = u.a === ich() ? 'a_gelesen' : 'b_gelesen', jetzt = new Date().toISOString(), upd = {}; upd[feld] = jetzt;
    u[feld] = jetzt; zahlAnzeigen();
    N.sb.from('unterhaltungen').update(upd).eq('id', id).then(function () {}, function () {});
  }

  /* ---------- Unterhaltung mit jemandem öffnen (aus Netzwerk, Einkauf, Jobs) ---------- */
  function mit(andererId, text) {
    if (text) vorlage = String(text).slice(0, 1000);
    var meine = ich();
    if (!meine) { say('Bitte zuerst anmelden'); N.zumKonto(); return; }
    if (andererId === meine) return;
    var a = meine < andererId ? meine : andererId, b = meine < andererId ? andererId : meine;
    var da = unterhaltungen.filter(function (u) { return u.a === a && u.b === b; })[0];
    if (da) { oeffnen(da.id); return; }
    N.abfrage(function () { return N.sb.from('unterhaltungen').insert({ a: a, b: b }).select().single(); }).then(function (r) {
      if (r.error && r.error.code === '23505') {
        return N.sb.from('unterhaltungen').select('*').eq('a', a).eq('b', b).single().then(function (x) { if (x.data) { unterhaltungen.unshift(x.data); oeffnen(x.data.id); } });
      }
      if (r.error) { say('Unterhaltung konnte nicht gestartet werden'); return; }
      unterhaltungen.unshift(r.data);
      N.sb.from('profiles').select('id,name,betrieb,rolle,ort').eq('id', andererId).maybeSingle().then(function (p) { if (p && p.data) namen[p.data.id] = p.data; oeffnen(r.data.id); });
    });
  }
  function knopfFuer(andererId, text) {
    if (!ich() || andererId === ich()) return null;
    return el('button', { class: 'nzBtn', type: 'button', text: text || 'Nachricht schreiben', onclick: function (ev) { ev.stopPropagation(); mit(andererId); } });
  }

  /* ---------- Echtzeit ---------- */
  function echtzeit() {
    if (kanal) { try { N.sb.removeChannel(kanal); } catch (e) {} kanal = null; }
    if (timer) { clearInterval(timer); timer = null; }
    if (!ich()) return;
    try {
      kanal = N.sb.channel('nachrichten-' + ich().slice(0, 8))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'nachrichten' }, function (ev) {
          var m = ev.new; if (!m) return;
          if (m.unterhaltung === offen && !nachrichten.some(function (x) { return x.id === m.id; })) { nachrichten.push(m); verlaufZeichnen(); gelesen(offen); }
          laden().then(function () { if (!offen && document.body.getAttribute('data-ansicht') === 'chat') zeichnen(); });
        })
        .subscribe();
    } catch (e) { kanal = null; }
    timer = setInterval(function () { if (!document.hidden) laden().then(function () { if (!offen && document.body.getAttribute('data-ansicht') === 'chat') zeichnen(); }); }, 30000);
  }

  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'chat') { laden().then(zeichnen); if (offen) { /* bleibt offen */ } } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ich()) laden(); });
  if (N.beiAnmeldung) N.beiAnmeldung(function () {
    knopf.hidden = !ich(); unterhaltungen = []; offen = null; laden(); echtzeit();
  });
  knopf.hidden = !ich();

  window.NETCOOK_CHAT = { mit: mit, knopf: knopfFuer };
})();
