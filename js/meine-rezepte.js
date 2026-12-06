/* NETCOOK · Meine Rezepte (privat, nur auf diesem Gerät) – jetzt mit Fotos
   Rezepte stehen wie bisher im localStorage ("netcook_book"),
   Fotos liegen in IndexedDB, weil localStorage nur ca. 5 MB fasst.
   Ersetzt renderBook / saveMyRx / delRx aus index.html. Nutzerdaten nur per textContent. */
(function () {
  'use strict';
  var MAX_FOTOS = 6;
  var liste = document.getElementById('myRxList');
  var form = document.querySelector('#v-mybook .newRx');
  if (!liste || !form) return;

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
  function lesen() { try { return JSON.parse(localStorage.getItem('netcook_book')) || []; } catch (e) { return []; } }
  function schreiben(b) { localStorage.setItem('netcook_book', JSON.stringify(b)); }

  /* ---------- IndexedDB für Fotos ---------- */
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (ok, fehler) {
      if (!window.indexedDB) { fehler(new Error('kein IndexedDB')); return; }
      var r = indexedDB.open('netcook', 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('fotos')) r.result.createObjectStore('fotos'); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { fehler(r.error); };
    });
    return dbP;
  }
  function tx(modus, fn) {
    return db().then(function (d) {
      return new Promise(function (ok, fehler) {
        var t = d.transaction('fotos', modus), s = t.objectStore('fotos'), erg;
        erg = fn(s);
        t.oncomplete = function () { ok(erg instanceof IDBRequest ? erg.result : erg); };
        t.onerror = function () { fehler(t.error); };
        t.onabort = function () { fehler(t.error); };
      });
    });
  }
  function fotoSpeichern(id, blob) { return tx('readwrite', function (s) { s.put(blob, id); }); }
  function fotoLaden(id) { return tx('readonly', function (s) { return s.get(id); }); }
  function fotosLoeschen(ids) { return (ids && ids.length) ? tx('readwrite', function (s) { ids.forEach(function (id) { s.delete(id); }); }) : Promise.resolve(); }
  function neueId() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function verkleinern(datei) {
    return new Promise(function (ok, fehler) {
      var url = URL.createObjectURL(datei), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); fehler(new Error('bild')); };
      img.onload = function () {
        var max = 1600, f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : fehler(new Error('bild')); }, 'image/jpeg', 0.85);
      };
      img.src = url;
    });
  }

  /* ---------- Öffentliche Schnittstelle (auch für den Import in Rezepte & Ideen) ---------- */
  // eintrag: {name, ing, steps}; dateien: File/Blob-Liste
  function hinzufuegen(eintrag, dateien) {
    var ids = [];
    var kette = Promise.resolve();
    (dateien || []).slice(0, MAX_FOTOS).forEach(function (d) {
      kette = kette.then(function () { return verkleinern(d); }).then(function (blob) {
        var id = neueId(); return fotoSpeichern(id, blob).then(function () { ids.push(id); });
      });
    });
    return kette.then(function () {
      var b = lesen();
      b.unshift({ name: eintrag.name, ing: eintrag.ing || '', steps: eintrag.steps || '', restaurant: (eintrag.restaurant || '').slice(0, 150), fotos: ids, date: new Date().toLocaleDateString('de-DE') });
      try { schreiben(b); } catch (e) { fotosLoeschen(ids); throw e; }
      zeichnen();
    }, function (e) { fotosLoeschen(ids); throw e; });
  }
  window.NETCOOK_BUCH = { hinzufuegen: hinzufuegen, MAX_FOTOS: MAX_FOTOS };

  /* ---------- Fotoauswahl im Formular ---------- */
  var gewaehlt = [];
  var vorschau = el('div', { class: 'bFotoListe' });
  var input = el('input', { id: 'rxFotos', type: 'file', accept: 'image/*', multiple: 'multiple', style: 'display:none' });
  var knopf = el('button', { type: 'button', class: 'nzBtn', style: 'background:transparent;color:var(--green);margin:.2rem 0 .4rem', text: 'Fotos hinzufügen', onclick: function () { input.click(); } });
  function auswahlZeichnen() {
    clear(vorschau);
    gewaehlt.forEach(function (f, i) {
      vorschau.appendChild(el('div', { class: 'bFoto' }, [
        el('img', { src: f.url, alt: 'Foto ' + (i + 1) }),
        el('button', { type: 'button', class: 'bFotoWeg', 'aria-label': 'Foto ' + (i + 1) + ' entfernen', text: '×', onclick: function () { URL.revokeObjectURL(f.url); gewaehlt.splice(i, 1); auswahlZeichnen(); } })
      ]));
    });
    knopf.style.display = gewaehlt.length >= MAX_FOTOS ? 'none' : '';
    knopf.textContent = gewaehlt.length ? 'Weitere Fotos hinzufügen' : 'Fotos hinzufügen';
  }
  input.addEventListener('change', function () {
    var neu = Array.prototype.slice.call(input.files || []).filter(function (d) { return /^image\//.test(d.type); });
    var platz = MAX_FOTOS - gewaehlt.length;
    if (neu.length > platz) say('Höchstens ' + MAX_FOTOS + ' Fotos pro Rezept');
    neu.slice(0, platz).forEach(function (d) { gewaehlt.push({ datei: d, url: URL.createObjectURL(d) }); });
    input.value = ''; auswahlZeichnen();
  });
  form.appendChild(el('div', { class: 'bGruppe', style: 'margin-top:.6rem' }, [
    el('label', { for: 'rxFotos', text: 'Fotos (bis zu ' + MAX_FOTOS + ', bleiben nur auf diesem Gerät)', style: 'display:block;font-size:.82rem;font-weight:600;color:var(--soft);margin-bottom:.3rem' }),
    vorschau, knopf, input
  ]));
  auswahlZeichnen();

  window.saveMyRx = function () {
    var n = document.getElementById('rxName').value.trim();
    if (!n) { say('Bitte Namen eintippen'); return; }
    var btn = document.querySelector('#v-mybook button[onclick="saveMyRx()"]');
    if (btn) { btn.disabled = true; btn.textContent = gewaehlt.length ? 'Fotos werden gespeichert …' : 'Wird gespeichert …'; }
    var restFeld = document.getElementById('rxRest');
    hinzufuegen({ name: n, ing: document.getElementById('rxIng').value.trim(), steps: document.getElementById('rxSteps').value.trim(), restaurant: restFeld ? restFeld.value.trim().slice(0, 150) : '' }, gewaehlt.map(function (f) { return f.datei; }))
      .then(function () {
        ['rxName', 'rxIng', 'rxSteps', 'rxRest'].forEach(function (id) { var f = document.getElementById(id); if (f) f.value = ''; });
        gewaehlt.forEach(function (f) { URL.revokeObjectURL(f.url); }); gewaehlt = []; auswahlZeichnen();
        say('„' + n + '“ gespeichert');
      }, function () { say('Speichern fehlgeschlagen – vielleicht ist der Gerätespeicher voll'); })
      .then(function () { if (btn) { btn.disabled = false; btn.textContent = 'Rezept speichern'; } });
  };

  /* ---------- Liste ---------- */
  var offeneUrls = [];
  function zeichnen() {
    offeneUrls.forEach(function (u) { URL.revokeObjectURL(u); }); offeneUrls = [];
    var b = lesen();
    var cnt = document.getElementById('myCnt'); if (cnt) cnt.textContent = b.length;
    clear(liste);
    if (!b.length) { liste.appendChild(el('div', { class: 'pad subT', text: 'Noch keine eigenen Rezepte.' })); return; }
    b.forEach(function (r, i) {
      var galerie = el('div', { class: 'bGalerie' });
      var karte = el('div', { class: 'myRx' }, [
        el('div', { class: 'rx', text: r.name }),
        el('div', { class: 'mt', text: r.date || '' }),
        r.restaurant ? el('div', { class: 'bRestaurant' }, ['Auf der Karte bei ', el('a', { href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(r.restaurant), target: '_blank', rel: 'noopener', text: r.restaurant })]) : null,
        (r.fotos && r.fotos.length) ? galerie : null,
        el('div', { class: 'ing', style: 'white-space:pre-line', text: r.ing || '—' }),
        r.steps ? el('div', { class: 'ing', style: 'white-space:pre-line', text: r.steps }) : null,
        el('button', { class: 'action red', style: 'min-height:48px;margin-top:10px', text: 'Löschen', onclick: function () { loeschen(i); } })
      ]);
      liste.appendChild(karte);
      (r.fotos || []).forEach(function (id, k) {
        fotoLaden(id).then(function (blob) {
          if (!blob) return;
          var u = URL.createObjectURL(blob); offeneUrls.push(u);
          galerie.appendChild(el('a', { href: u, target: '_blank', rel: 'noopener', 'aria-label': 'Foto ' + (k + 1) + ' groß ansehen' }, [el('img', { src: u, alt: 'Foto ' + (k + 1) + ' zu ' + r.name, loading: 'lazy' })]));
        }, function () {});
      });
    });
  }
  var loeschFrage = -1;
  function loeschen(i) {
    var b = lesen(), r = b[i];
    if (!r) return;
    if (loeschFrage !== i) { loeschFrage = i; say('Nochmal auf „Löschen“ tippen, um „' + r.name + '“ zu löschen'); setTimeout(function () { if (loeschFrage === i) loeschFrage = -1; }, 4000); return; }
    loeschFrage = -1;
    b.splice(i, 1); schreiben(b);
    fotosLoeschen(r.fotos || []).then(function () {}, function () {});
    zeichnen(); say('Gelöscht');
  }
  window.renderBook = zeichnen;
  window.delRx = loeschen;
  zeichnen();
})();
