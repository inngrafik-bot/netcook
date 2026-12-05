/* NETCOOK · Datenschutzfreundliche Nutzungsmessung (Beta)
   - zählt anonym, welche Bereiche geöffnet werden (ohne Konto, ohne IP, ohne Cookies)
   - trägt für angemeldete Konten einmal pro Tag „aktiv“ ein (für die Wiederkehr), Löschung nach 400 Tagen
   Nur für Admins: Auswertung unter Moderation → Beta-Statistik. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  if (!N || !N.sb) return;
  var BEREICHE = ['start', 'rezepte', 'mybook', 'timer', 'shop', 'netz', 'kalk', 'haccp', 'week', 'jobs', 'photos'];
  var gezaehlt = {}; // pro Seitenaufruf jeden Bereich nur einmal

  function zaehle(ereignis) {
    if (gezaehlt[ereignis]) return;
    gezaehlt[ereignis] = true;
    try { N.sb.from('nutzung_ereignisse').insert({ ereignis: ereignis, angemeldet: !!N.session() }).then(function () {}, function () {}); } catch (e) {}
  }
  function heute() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function aktivEintragen(session) {
    if (!session) return;
    var key = 'netcook_aktiv_' + session.user.id.slice(0, 8);
    try { if (localStorage.getItem(key) === heute()) return; } catch (e) {}
    try {
      N.sb.from('aktivitaet').insert({ nutzer: session.user.id }).then(function (r) {
        if (r && (!r.error || r.error.code === '23505')) { try { localStorage.setItem(key, heute()); } catch (e) {} }
      }, function () {});
    } catch (e) {}
  }

  document.addEventListener('netcook:ansicht', function (e) { if (BEREICHE.indexOf(e.detail) >= 0) zaehle(e.detail); });
  window.NETCOOK_MESSUNG = { zaehle: zaehle };
  setTimeout(function () { zaehle('start'); }, 1500);
  if (N.beiAnmeldung) N.beiAnmeldung(aktivEintragen);

  /* ---------- Auswertung für Admins ---------- */
  var NAMEN = { start: 'Startseite', rezepte: 'Rezepte & Ideen', mybook: 'Meine Rezepte', timer: 'Timer', shop: 'Einkauf', netz: 'Netzwerk', kalk: 'Kalkulation', haccp: 'HACCP', week: 'Dienstplan', jobs: 'Jobbörse', photos: 'Gerichtfotos', beitrag_neu: 'Beitrag veröffentlicht', job_neu: 'Jobanzeige aufgegeben', meldung: 'Meldung' };
  function tagIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function vor(n) { var d = new Date(); d.setDate(d.getDate() - n); return tagIso(d); }

  function statistik(ziel) {
    while (ziel.firstChild) ziel.removeChild(ziel.firstChild);
    var p = document.createElement('p'); p.className = 'subT'; p.textContent = 'Lade …'; ziel.appendChild(p);
    Promise.all([
      N.sb.from('aktivitaet').select('nutzer,tag').gte('tag', vor(56)).limit(20000),
      N.sb.from('nutzung_ereignisse').select('tag,ereignis,angemeldet').gte('tag', vor(30)).limit(50000)
    ]).then(function (r) {
      while (ziel.firstChild) ziel.removeChild(ziel.firstChild);
      if (r[0].error || r[1].error) { p.textContent = 'Statistik konnte nicht geladen werden.'; ziel.appendChild(p); return; }
      var akt = r[0].data || [], ev = r[1].data || [];
      function aktiveSeit(von, bis) { var s = {}; akt.forEach(function (a) { if (a.tag >= von && a.tag <= (bis || '9999')) s[a.nutzer] = 1; }); return s; }
      var w0 = aktiveSeit(vor(6)), w1 = aktiveSeit(vor(13), vor(7)), m = aktiveSeit(vor(29));
      var n0 = Object.keys(w0).length, n1 = Object.keys(w1).length, wieder = Object.keys(w1).filter(function (u) { return w0[u]; }).length;
      var zahlen = [
        ['Aktive Konten, letzte 7 Tage', n0],
        ['Aktive Konten, letzte 30 Tage', Object.keys(m).length],
        ['Wiederkehr (aktiv in Vorwoche und diese Woche)', n1 ? wieder + ' von ' + n1 + ' (' + Math.round(wieder / n1 * 100) + ' %)' : '–']
      ];
      var tab = document.createElement('dl'); tab.className = 'kalkWerte';
      zahlen.forEach(function (z) { var dt = document.createElement('dt'); dt.textContent = z[0]; var dd = document.createElement('dd'); dd.className = 'stark'; dd.textContent = String(z[1]); tab.appendChild(dt); tab.appendChild(dd); });
      ziel.appendChild(tab);
      var h = document.createElement('h3'); h.className = 'secT'; h.style.fontSize = '1.1rem'; h.textContent = 'Geöffnete Bereiche, letzte 30 Tage'; ziel.appendChild(h);
      var z = {}; ev.forEach(function (e) { z[e.ereignis] = (z[e.ereignis] || 0) + 1; });
      var max = Math.max.apply(null, Object.keys(z).map(function (k) { return z[k]; }).concat([1]));
      Object.keys(z).sort(function (a, b) { return z[b] - z[a]; }).forEach(function (k) {
        var zeile = document.createElement('div'); zeile.className = 'statZeile';
        var l = document.createElement('span'); l.textContent = NAMEN[k] || k;
        var balken = document.createElement('span'); balken.className = 'statBalken'; balken.style.width = Math.max(4, Math.round(z[k] / max * 100)) + '%';
        var w = document.createElement('b'); w.textContent = String(z[k]);
        var bahn = document.createElement('span'); bahn.className = 'statBahn'; bahn.appendChild(balken);
        zeile.appendChild(l); zeile.appendChild(bahn); zeile.appendChild(w); ziel.appendChild(zeile);
      });
      if (!ev.length) { var leer = document.createElement('p'); leer.className = 'subT'; leer.textContent = 'Noch keine Daten.'; ziel.appendChild(leer); }
      var hin = document.createElement('p'); hin.className = 'subT'; hin.style.fontSize = '.8rem';
      hin.textContent = 'Bereiche werden anonym gezählt (einmal pro Seitenaufruf). Aktive Konten: ein Eintrag pro Konto und Tag, wird nach 400 Tagen gelöscht.';
      ziel.appendChild(hin);
    });
  }
  window.NETCOOK_MESSUNG.statistik = statistik;
})();
