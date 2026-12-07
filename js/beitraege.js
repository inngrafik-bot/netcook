/* NETCOOK · Rezepte und Ideen (Supabase-Tabelle beitraege)
   Lesen, suchen, veröffentlichen, eigene löschen, fremde melden.
   Nutzerdaten werden nur per textContent gesetzt. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('beitragRoot');
  if (!root) return;

  var filter = 'alle', suche = '', offen = {}, formOffen = false, meldeOffen = null, loeschFrage = null, ladeNr = 0;
  var GRUENDE = [['urheberrecht', 'Urheberrecht verletzt'], ['unangemessen', 'Unangemessen'], ['spam', 'Werbung / Spam'], ['falsch', 'Fachlich gefährlich oder falsch'], ['sonstiges', 'Sonstiges']];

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
  function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function datum(iso) { try { return new Date(iso).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function feld(label, id, opts) {
    opts = opts || {};
    var input = opts.area ? el('textarea', { id: id, rows: opts.rows || 4, maxlength: opts.max || 4000, placeholder: opts.ph || '' })
                          : el('input', { id: id, type: opts.type || 'text', maxlength: opts.max || 120, placeholder: opts.ph || '' });
    input.className = 'bFeld';
    return el('div', { class: 'bGruppe' }, [el('label', { for: id, text: label }), input]);
  }

  /* ---------- Gerüst ---------- */
  var kopf = el('div', { class: 'card pad' });
  var liste = el('div', {});
  root.appendChild(kopf);
  root.appendChild(liste);

  var sucheInput = el('input', { id: 'bSuche', type: 'search', class: 'bSuche', placeholder: 'Suchen: Zutat, Gericht, Stichwort', 'aria-label': 'Rezepte und Ideen durchsuchen' });
  var suchTimer = null;
  sucheInput.addEventListener('input', function () { clearTimeout(suchTimer); suchTimer = setTimeout(function () { suche = sucheInput.value.trim(); laden(); }, 300); });

  var filterLeiste = el('div', { class: 'ntabs', role: 'tablist', 'aria-label': 'Art', style: 'grid-template-columns:repeat(3,minmax(0,1fr))' });
  [['alle', 'Alle'], ['rezept', 'Rezepte'], ['idee', 'Ideen']].forEach(function (f) {
    filterLeiste.appendChild(el('button', { role: 'tab', 'data-bf': f[0], 'aria-selected': String(f[0] === filter), text: f[1],
      onclick: function () { filter = f[0]; filterLeiste.querySelectorAll('[data-bf]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-bf') === filter)); }); laden(); } }));
  });

  var formBox = el('div', {});

  function renderKopf() {
    clear(kopf);
    kopf.appendChild(el('h1', { class: 'secT', text: 'Rezepte & Ideen' }));
    kopf.appendChild(el('p', { class: 'subT', text: 'Aus der Netcook-Community. Deine privaten Rezepte findest du unter „Meine Rezepte“.' }));
    var reihe = el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap' });
    reihe.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: formOffen ? 'Formular schließen' : 'Beitrag veröffentlichen',
      onclick: function () {
        if (!N || !N.session()) { say('Zum Veröffentlichen bitte zuerst anmelden'); if (N) N.zumKonto(); return; }
        formOffen = !formOffen; if (!formOffen) fotosLeeren(); renderKopf();
      } }));
    reihe.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Meine Rezepte', onclick: function () { window.go('mybook'); } }));
    kopf.appendChild(reihe);
    clear(formBox);
    if (formOffen) renderForm();
    kopf.appendChild(formBox);
    kopf.appendChild(el('div', { style: 'margin-top:1rem' }, [sucheInput]));
    kopf.appendChild(filterLeiste);
  }

  /* ---------- Veröffentlichen ---------- */
  var formArt = 'rezept';
  function renderForm() {
    var art = el('div', { class: 'ntabs', role: 'radiogroup', 'aria-label': 'Art des Beitrags', style: 'grid-template-columns:repeat(2,minmax(0,1fr));margin:1rem 0' });
    [['rezept', 'Rezept'], ['idee', 'Idee / Technik']].forEach(function (o) {
      art.appendChild(el('button', { role: 'radio', 'aria-checked': String(formArt === o[0]), 'aria-selected': String(formArt === o[0]), text: o[1],
        onclick: function () { formArt = o[0]; clear(formBox); renderForm(); } }));
    });
    formBox.appendChild(art);
    if (formArt === 'rezept') formBox.appendChild(importBox());
    formBox.appendChild(feld('Titel', 'bTitel', { max: 120, ph: formArt === 'rezept' ? 'z.B. Rehrücken mit Quittenjus' : 'z.B. Kalt angesetzter Fond' }));
    if (formArt === 'rezept') {
      formBox.appendChild(feld('Portionen', 'bPort', { type: 'number', max: 3, ph: '4' }));
      formBox.appendChild(feld('Zutaten (eine pro Zeile)', 'bZut', { area: true, max: 3000, rows: 5, ph: '800 g Rehrücken\n2 Quitten' }));
      formBox.appendChild(feld('Zubereitung', 'bZub', { area: true, max: 6000, rows: 6 }));
    } else {
      formBox.appendChild(feld('Beschreibung', 'bText', { area: true, max: 4000, rows: 6 }));
    }
    formBox.appendChild(fotoAuswahl());
    formBox.appendChild(feld('Stichwörter (mit Komma trennen)', 'bTags', { max: 300, ph: 'Wild, Herbst, Fermentation' }));
    if (formArt === 'rezept') {
      formBox.appendChild(feld('Quelle (bei fremden Rezepten Pflicht)', 'bQuelle', { max: 300, ph: 'https://… oder Buch: Titel, Autor' }));
      formBox.appendChild(feld('Gibt es das Gericht in einem Restaurant? (optional)', 'bRest', { max: 150, ph: 'z. B. Gasthaus Zur Linde, Salzburg' }));
      formBox.appendChild(feld('Website des Restaurants (optional)', 'bRestUrl', { type: 'url', max: 300, ph: 'https://…' }));
      var pr = N.profil && N.profil();
      setTimeout(function () {
        var f = document.getElementById('bRest');
        if (f && !f.value && pr && pr.rolle !== 'lieferant' && pr.betrieb) f.value = [pr.betrieb, pr.ort].filter(Boolean).join(', ');
      }, 0);
    }
    var re = el('input', { type: 'checkbox', id: 'bRechte', style: 'width:24px;height:24px;accent-color:var(--green);flex-shrink:0' });
    formBox.appendChild(el('label', { for: 'bRechte', style: 'display:flex;gap:.7rem;align-items:flex-start;font-size:.9rem;margin:.2rem 0 .6rem;line-height:1.45' }, [re,
      formArt === 'rezept'
        ? 'Ich darf diesen Inhalt veröffentlichen: Es ist mein eigenes Rezept, oder ich habe die Erlaubnis bzw. habe es in eigenen Worten neu geschrieben. Fotos habe ich selbst gemacht oder darf sie verwenden. Die Quelle wird beim Beitrag angezeigt.'
        : 'Ich darf diesen Inhalt veröffentlichen: Text und Fotos stammen von mir, oder ich habe die Erlaubnis dafür.']));
    formBox.appendChild(el('p', { class: 'subT', style: 'font-size:.82rem', text: 'Rezepttexte aus Büchern oder von Websites sind urheberrechtlich geschützt. Ohne Erlaubnis bitte nur privat speichern. Gemeldete Verstöße werden ausgeblendet. Sichtbar für alle angemeldeten Nutzer.' }));
    formBox.appendChild(el('button', { class: 'action dark bSenden', text: 'Veröffentlichen', onclick: speichern }));
    if (formArt === 'rezept') formBox.appendChild(el('button', { class: 'action', text: 'Nur privat speichern (Meine Rezepte)', onclick: privatSpeichern }));
  }


  /* ---------- Fotos zum Beitrag (bis zu 6) ---------- */
  var MAX_FOTOS = 6, fotos = [];   // [{datei, url}]
  function fotoAuswahl() {
    var box = el('div', { class: 'bGruppe' });
    box.appendChild(el('label', { for: 'bFotos', text: 'Fotos (bis zu ' + MAX_FOTOS + ')' }));
    var vorschau = el('div', { class: 'bFotoListe' });
    var input = el('input', { id: 'bFotos', type: 'file', accept: 'image/*', multiple: 'multiple', style: 'display:none' });
    var knopf = el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', type: 'button', text: 'Fotos hinzufügen', onclick: function () { input.click(); } });
    function zeichnen() {
      clear(vorschau);
      fotos.forEach(function (f, i) {
        vorschau.appendChild(el('div', { class: 'bFoto' }, [
          el('img', { src: f.url, alt: 'Foto ' + (i + 1) }),
          el('button', { type: 'button', class: 'bFotoWeg', 'aria-label': 'Foto ' + (i + 1) + ' entfernen', text: '×', onclick: function () { URL.revokeObjectURL(f.url); fotos.splice(i, 1); zeichnen(); } })
        ]));
      });
      knopf.style.display = fotos.length >= MAX_FOTOS ? 'none' : '';
      knopf.textContent = fotos.length ? 'Weitere Fotos hinzufügen' : 'Fotos hinzufügen';
    }
    input.addEventListener('change', function () {
      var neu = Array.prototype.slice.call(input.files || []).filter(function (d) { return /^image\//.test(d.type); });
      var platz = MAX_FOTOS - fotos.length;
      if (neu.length > platz) say('Höchstens ' + MAX_FOTOS + ' Fotos pro Beitrag');
      neu.slice(0, platz).forEach(function (d) { fotos.push({ datei: d, url: URL.createObjectURL(d) }); });
      input.value = ''; zeichnen();
    });
    zeichnen();
    box.appendChild(vorschau); box.appendChild(knopf); box.appendChild(input);
    return box;
  }
  function fotosLeeren() { fotos.forEach(function (f) { URL.revokeObjectURL(f.url); }); fotos = []; }

  function zufallsName() {
    var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function fotosHochladen(uid, fortschritt) {
    var pfade = [], i = 0;
    function naechstes() {
      if (i >= fotos.length) return Promise.resolve(pfade);
      var f = fotos[i++];
      fortschritt(i, fotos.length);
      return verkleinern(f.datei).then(function (blob) {
        var pfad = uid + '/' + zufallsName() + '.jpg';
        return N.sb.storage.from('beitragsbilder').upload(pfad, blob, { contentType: 'image/jpeg', upsert: false }).then(function (r) {
          if (r.error) throw r.error;
          pfade.push(pfad); return naechstes();
        });
      });
    }
    return naechstes().catch(function (e) { bilderLoeschen(pfade); throw e; });
  }
  function bilderLoeschen(pfade) { if (pfade && pfade.length) N.sb.storage.from('beitragsbilder').remove(pfade).then(function () {}, function () {}); }
  function bildUrl(pfad) { return N.sb.storage.from('beitragsbilder').getPublicUrl(pfad).data.publicUrl; }

  /* ---------- Import aus Link ---------- */
  function importBox() {
    var box = el('div', { class: 'bImport' });
    box.appendChild(el('p', { class: 'eyebrow', text: 'Rezept übernehmen' }));
    var urlIn = el('input', { id: 'bImpUrl', type: 'url', class: 'bFeld', placeholder: 'Link zum Rezept einfügen', 'aria-label': 'Link zum Rezept' });
    var urlBtn = el('button', { class: 'nzBtn', text: 'Aus Link übernehmen', onclick: function () { vonLink(urlIn.value.trim(), urlBtn); } });
    box.appendChild(el('div', { style: 'display:flex;gap:.5rem;flex-wrap:wrap;align-items:center' }, [el('div', { style: 'flex:1 1 220px' }, [urlIn]), urlBtn]));
    box.appendChild(el('p', { class: 'subT', style: 'font-size:.8rem;margin:.4rem 0 0', text: 'Die Felder unten werden ausgefüllt. Prüfe Mengen und Schritte vor dem Speichern.' }));
    return box;
  }

  function laeuft(btn, an, text) { btn.disabled = an; if (an) { btn.dataset.alt = btn.textContent; btn.textContent = text; } else if (btn.dataset.alt) btn.textContent = btn.dataset.alt; }

  function funktionsFehler(err, data) {
    if (data && data.text) return Promise.resolve(data.text);
    var ctx = err && err.context;
    if (ctx && typeof ctx.json === 'function') return ctx.json().then(function (j) { return (j && j.text) || 'Das hat nicht geklappt.'; }, function () { return 'Das hat nicht geklappt.'; });
    return Promise.resolve('Das hat nicht geklappt. Bitte versuch es noch einmal.');
  }

  function einsetzen(d, quelle) {
    var set = function (id, val) { var e = document.getElementById(id); if (e && val != null && val !== '') e.value = val; };
    set('bTitel', d.titel); set('bPort', d.portionen);
    set('bZut', (d.zutaten || []).join('\n'));
    set('bZub', (d.schritte || []).map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n'));
    if (quelle) set('bQuelle', quelle);
    var t = document.getElementById('bTitel'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function vonLink(url, btn) {
    if (!/^https?:\/\/\S+\.\S+/.test(url)) { say('Bitte einen vollständigen Link mit https:// einfügen'); return; }
    laeuft(btn, true, 'Wird geladen …');
    N.sb.functions.invoke('rezept-import', { body: { url: url } }).then(function (r) {
      laeuft(btn, false);
      if (r.error || !r.data || r.data.fehler) return funktionsFehler(r.error, r.data).then(say);
      einsetzen(r.data, r.data.quelle); say('Rezept übernommen – bitte prüfen');
    }, function () { laeuft(btn, false); say('Keine Verbindung. Bitte später nochmal.'); });
  }

  function verkleinern(datei) {
    return new Promise(function (ok, fehler) {
      var fr = new FileReader();
      fr.onerror = function () { fehler(new Error('lesen')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { fehler(new Error('bild')); };
        img.onload = function () {
          var max = 1600, w = img.naturalWidth, h = img.naturalHeight, f = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (blob) { blob ? ok(blob) : fehler(new Error('bild')); }, 'image/jpeg', 0.85);
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(datei);
    });
  }

  function privatSpeichern() {
    var titel = v('bTitel');
    if (titel.length < 3) { say('Bitte einen Titel mit mindestens 3 Zeichen'); return; }
    var q = v('bQuelle');
    var eintrag = { name: titel, ing: v('bZut'), steps: v('bZub') + (q ? '\n\nQuelle: ' + q : ''), restaurant: v('bRest') || '' };
    if (!window.NETCOOK_BUCH) { say('Speichern nicht möglich'); return; }
    window.NETCOOK_BUCH.hinzufuegen(eintrag, fotos.map(function (f) { return f.datei; })).then(function () {
      fotosLeeren(); formOffen = false; renderKopf(); say('In „Meine Rezepte“ gespeichert (nur auf diesem Gerät)');
    }, function () { say('Speichern fehlgeschlagen – vielleicht ist der Gerätespeicher voll'); });
  }

  function speichern() {
    var titel = v('bTitel');
    if (titel.length < 3) { say('Bitte einen Titel mit mindestens 3 Zeichen'); return; }
    var row = { art: formArt, titel: titel,
      tags: v('bTags').split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 12) };
    if (formArt === 'rezept') {
      row.zutaten = v('bZut'); row.zubereitung = v('bZub');
      var p = parseInt(v('bPort'), 10); if (p > 0 && p <= 500) row.portionen = p;
      if (!row.zutaten || !row.zubereitung) { say('Bitte Zutaten und Zubereitung ausfüllen'); return; }
      var q = v('bQuelle');
      if (q && !/^(https?:\/\/|Foto: |Buch: )/.test(q)) q = 'Buch: ' + q;
      row.quelle = q.slice(0, 300);
      var rest = v('bRest'), restUrl = v('bRestUrl');
      if (rest && rest.length < 2) { say('Restaurant-Name ist zu kurz'); return; }
      if (restUrl && !/^https:\/\/[^\s]+\.[^\s]+/.test(restUrl)) { say('Website bitte mit https:// angeben'); return; }
      row.restaurant = rest ? rest.slice(0, 150) : null;
      row.restaurant_url = rest && restUrl ? restUrl.slice(0, 300) : null;

    } else {
      row.text = v('bText');
      if (!row.text) { say('Bitte eine Beschreibung schreiben'); return; }
    }
    if (!document.getElementById('bRechte').checked) { say('Bitte bestätige, dass du den Inhalt veröffentlichen darfst.' + (formArt === 'rezept' ? ' Sonst: nur privat speichern.' : '')); return; }
    var btn = document.querySelector('#beitragRoot .bSenden');
    var uid = N.session().user.id;
    if (btn) btn.disabled = true;
    fotosHochladen(uid, function (n, von) { if (btn) btn.textContent = 'Foto ' + n + ' von ' + von + ' wird hochgeladen …'; }).then(function (pfade) {
      row.bilder = pfade;
      if (btn) btn.textContent = 'Wird veröffentlicht …';
      return N.sb.from('beitraege').insert(row).then(function (r) {
        if (r.error) { bilderLoeschen(pfade); throw r.error; }
        fotosLeeren(); formOffen = false; renderKopf(); say('Veröffentlicht ✓'); laden(); if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle('beitrag_neu');
      });
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'Veröffentlichen'; }
      say('Veröffentlichen fehlgeschlagen. Prüf deine Verbindung und versuch es noch einmal.');
    });
  }

  /* ---------- Liste ---------- */
  function laden() {
    clear(liste);
    if (!N || !N.sb) { liste.appendChild(el('p', { class: 'subT', text: 'Online-Bereich noch nicht eingerichtet.' })); return; }
    if (!N.session()) {
      liste.appendChild(el('div', { class: 'card pad' }, [
        el('p', { class: 'subT', text: 'Rezepte und Ideen der Community siehst du nach der Anmeldung.' }),
        el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Zur Anmeldung', onclick: function () { N.zumKonto(); } })
      ]));
      return;
    }
    var nr = ++ladeNr;
    liste.appendChild(el('p', { class: 'subT', text: 'Lade …' }));
    N.abfrage(function () {
      var q = N.sb.from('beitraege').select('id,autor,art,titel,text,zutaten,zubereitung,portionen,tags,quelle,restaurant,restaurant_url,bilder,created_at,entwurf,redaktion,allergene,profiles(name,betrieb,rolle)')
        .order('created_at', { ascending: false }).limit(50);
      if (filter !== 'alle') q = q.eq('art', filter);
      if (suche) q = q.textSearch('suche', suche, { type: 'websearch', config: 'german' });
      return q;
    }).then(function (r) {
      if (nr !== ladeNr) return;
      clear(liste);
      if (r.error) { liste.appendChild(N.fehlerBox(r)); return; }
      if (!r.data.length) { liste.appendChild(el('p', { class: 'subT', text: suche ? 'Nichts gefunden für „' + suche + '“.' : 'Noch keine Beiträge. Mach den Anfang!' })); return; }
      r.data.forEach(function (b) { liste.appendChild(karte(b)); });
    });
  }

  function karte(b) {
    var ich = N.session() && b.autor === N.session().user.id;
    var pr = b.profiles;
    var autor = b.redaktion ? 'Netcook Küche' : (ich ? 'Du' : (pr ? (pr.rolle === 'lieferant' ? (pr.betrieb || pr.name) : pr.name) : '') || 'Mitglied');
    var istOffen = !!offen[b.id];
    var k = el('article', { class: 'nz bKarte' });
    k.appendChild(el('p', { class: 'eyebrow', text: (b.art === 'rezept' ? 'Rezept' : 'Idee') + (b.entwurf ? ' · Entwurf – nur für dich sichtbar' : '') }));
    var titelBtn = el('button', { class: 'bTitel', 'aria-expanded': String(istOffen), text: b.titel,
      onclick: function () { offen[b.id] = !istOffen; k.replaceWith(karte(b)); } });
    k.appendChild(el('h3', { class: 'n1', style: 'margin:0' }, [titelBtn]));
    k.appendChild(el('div', { class: 'n2', text: autor + ' · ' + datum(b.created_at) + (b.portionen ? ' · ' + b.portionen + ' Portionen' : '') }));
    if (b.restaurant) {
      var ziel = b.restaurant_url && /^https:\/\//.test(b.restaurant_url) ? b.restaurant_url : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.restaurant);
      k.appendChild(el('div', { class: 'bRestaurant' }, [
        'Auf der Karte bei ', el('a', { href: ziel, target: '_blank', rel: 'noopener nofollow ugc', text: b.restaurant })
      ]));
    }

    var bilder = b.bilder || [];
    if (bilder.length && !istOffen) {
      k.appendChild(el('button', { class: 'bCover', type: 'button', 'aria-label': 'Beitrag öffnen', onclick: function () { offen[b.id] = true; k.replaceWith(karte(b)); } }, [
        el('img', { src: bildUrl(bilder[0]), alt: '', loading: 'lazy' }),
        bilder.length > 1 ? el('span', { class: 'bAnzahl', text: '+' + (bilder.length - 1) }) : null
      ]));
    }
    if (bilder.length && istOffen) {
      k.appendChild(el('div', { class: 'bGalerie' }, bilder.map(function (p, i) {
        var u = bildUrl(p);
        return el('a', { href: u, target: '_blank', rel: 'noopener', 'aria-label': 'Foto ' + (i + 1) + ' groß ansehen' }, [el('img', { src: u, alt: 'Foto ' + (i + 1) + ' zu ' + b.titel, loading: 'lazy' })]);
      })));
    }
    if (!istOffen) {
      var vorschau = (b.art === 'rezept' ? (b.zutaten || '').split('\n').slice(0, 3).join(', ') : (b.text || '')).slice(0, 160);
      if (vorschau) k.appendChild(el('div', { class: 'n2', text: vorschau + (vorschau.length >= 160 ? ' …' : '') }));
    } else if (b.art === 'rezept') {
      k.appendChild(el('h4', { class: 'bH', text: 'Zutaten' }));
      k.appendChild(el('ul', { class: 'bZutaten' }, (b.zutaten || '').split('\n').filter(function (z) { return z.trim(); }).map(function (z) { return el('li', { text: z.trim() }); })));
      k.appendChild(el('h4', { class: 'bH', text: 'Zubereitung' }));
      k.appendChild(el('div', { class: 'bText', text: b.zubereitung }));
    } else {
      k.appendChild(el('div', { class: 'bText', text: b.text }));
    }
    if (istOffen && b.quelle) {
      var web = /^https?:\/\//.test(b.quelle);
      var host = ''; try { host = web ? new URL(b.quelle).hostname.replace(/^www\./, '') : ''; } catch (e) {}
      k.appendChild(el('div', { class: 'n2', style: 'font-size:.85rem' }, ['Quelle: ', web ? el('a', { href: b.quelle, target: '_blank', rel: 'noopener nofollow ugc', text: host || b.quelle }) : b.quelle.replace(/^(Buch|Foto): /, '')]));
    }
    if (istOffen && b.allergene && b.allergene.length) k.appendChild(el('div', { class: 'n2', title: 'Allergenkennzeichnung nach österreichischem Codex (A–R)', text: 'Allergene: ' + b.allergene.join(', ') }));
    if (b.tags && b.tags.length) k.appendChild(el('div', { class: 'tags' }, b.tags.map(function (t) {
      return el('button', { class: 'tg', text: t, 'aria-label': 'Nach ' + t + ' suchen', onclick: function () { sucheInput.value = t; suche = t; laden(); } });
    })));

    if (istOffen) {
      var acts = el('div', { class: 'nzActs' });
      if (ich) {
        if (loeschFrage === b.id) {
          acts.appendChild(el('span', { class: 'n2', style: 'align-self:center', text: 'Wirklich löschen? Das kann nicht rückgängig gemacht werden.' }));
          acts.appendChild(el('button', { class: 'nzBtn', style: 'background:#9B3B26;border-color:#9B3B26;color:#fff', text: 'Ja, löschen', onclick: function () { loeschen(b); } }));
          acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Abbrechen', onclick: function () { loeschFrage = null; k.replaceWith(karte(b)); } }));
        } else {
          if (b.entwurf) acts.appendChild(el('button', { class: 'nzBtn', text: 'Veröffentlichen', onclick: function (ev) {
            ev.currentTarget.disabled = true;
            N.abfrage(function () { return N.sb.from('beitraege').update({ entwurf: false, created_at: new Date().toISOString() }).eq('id', b.id); }).then(function (r) {
              if (r.error) { say('Veröffentlichen fehlgeschlagen'); return; }
              b.entwurf = false; say('Veröffentlicht ✓'); k.replaceWith(karte(b));
            });
          } }));
          acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:#9B3B26;border-color:#9B3B26', text: 'Löschen', onclick: function () { loeschFrage = b.id; k.replaceWith(karte(b)); } }));
        }
      } else if (meldeOffen === b.id) {
        var sel = el('select', { id: 'mGrund', class: 'bFeld', 'aria-label': 'Grund der Meldung' });
        GRUENDE.forEach(function (g) { sel.appendChild(el('option', { value: g[0], text: g[1] })); });
        acts.appendChild(el('div', { style: 'width:100%' }, [sel]));
        acts.appendChild(el('button', { class: 'nzBtn', text: 'Meldung senden', onclick: function () { meldenSenden(b, sel.value); } }));
        acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Abbrechen', onclick: function () { meldeOffen = null; k.replaceWith(karte(b)); } }));
      } else {
        if (window.NETCOOK_MELDEN) acts.appendChild(window.NETCOOK_MELDEN.mehrMenue('Regelverstoß an Netcook melden', function () { meldeOffen = b.id; k.replaceWith(karte(b)); }));
      }
      k.appendChild(acts);
    }
    return k;
  }

  function loeschen(b) {
    N.sb.from('beitraege').delete().eq('id', b.id).then(function (r) {
      loeschFrage = null;
      if (r.error) { say('Löschen fehlgeschlagen'); return; }
      bilderLoeschen(b.bilder || []);
      say('Beitrag gelöscht'); laden();
    });
  }
  function meldenSenden(b, grund) {
    N.sb.from('meldungen').insert({ beitrag: b.id, grund: grund }).then(function (r) {
      meldeOffen = null;
      if (r.error) { say(r.error.code === '23505' ? 'Du hast diesen Beitrag schon gemeldet' : 'Melden fehlgeschlagen'); }
      else say('Danke, die Meldung ist eingegangen');
      laden();
    });
  }

  renderKopf();
  laden();
  if (N) N.beiAnmeldung(function () { laden(); });
})();
