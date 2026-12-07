/* NETCOOK · Vom Hof in die Küche
   Videoserie: Ein Koch aus der Region kocht mit dem Produkt eines Hofs bzw. Lieferanten.
   Folgen mit Kapiteln (YouTube, erst nach Antippen geladen), Rezept und direktem Draht zum Lieferanten.
   Veröffentlichte Folgen sind auch ohne Konto sichtbar (teilbar), anlegen und bearbeiten nur Admins. */
(function () {
  'use strict';
  var N = window.NETCOOK;
  var root = document.getElementById('hofRoot');
  if (!N || !N.sb || !root) return;
  var BUCKET = 'hofbilder';
  var folgen = [], lieferanten = {}, offen = null, bearbeiten = null, istAdmin = false, geladen = false;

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
  function zaehle(e) { if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle(e); }
  function bild(pfad) { return pfad ? N.sb.storage.from(BUCKET).getPublicUrl(pfad).data.publicUrl : ''; }
  function ytId(url) {
    var m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  /* ---------- Laden ---------- */
  function laden() {
    var s = N.session();
    var adminCheck = s ? N.sb.from('admins').select('nutzer').eq('nutzer', s.user.id).maybeSingle().then(function (r) { istAdmin = !!(r && r.data); }, function () { istAdmin = false; }) : Promise.resolve(istAdmin = false);
    return adminCheck.then(function () {
      return N.sb.from('hof_folgen').select('*').order('reihenfolge', { ascending: false }).order('created_at', { ascending: false }).limit(100);
    }).then(function (r) {
      geladen = true;
      if (!r || r.error) { folgen = []; return; }
      folgen = r.data || [];
      var ids = folgen.map(function (f) { return f.lieferant; }).filter(function (x, i, a) { return x && a.indexOf(x) === i && !lieferanten[x]; });
      if (!ids.length || !s) return;
      return N.sb.from('profiles').select('id,name,betrieb,ort,whatsapp,gruendungspartner').in('id', ids).then(function (p) {
        ((p && p.data) || []).forEach(function (x) { lieferanten[x.id] = x; });
      });
    }).then(function () { teaser(); if (aktiv()) zeichnen(); }, function () { geladen = true; teaser(); });
  }
  function aktiv() { return document.body.getAttribute('data-ansicht') === 'hof'; }

  /* ---------- Startseite: Teaser ---------- */
  var teaserBox = el('div', { class: 'card pad hofTeaser', id: 'hofTeaser', hidden: 'hidden' });
  var start = document.getElementById('v-start');
  if (start) { var erste = start.querySelector('.card'); if (erste && erste.nextSibling) start.insertBefore(teaserBox, erste.nextSibling); else start.appendChild(teaserBox); }
  function teaser() {
    clear(teaserBox);
    var sichtbar = folgen.filter(function (f) { return f.veroeffentlicht; });
    teaserBox.hidden = false;
    teaserBox.appendChild(el('p', { class: 'eyebrow', text: 'Neu auf Netcook' }));
    teaserBox.appendChild(el('h2', { class: 'secT', text: 'Vom Hof in die Küche' }));
    if (sichtbar.length) {
      var f = sichtbar[0];
      var b = el('button', { class: 'hofKarte', onclick: function () { oeffnen(f.id); } }, [
        f.titelbild ? el('img', { src: bild(f.titelbild), alt: '', loading: 'lazy' }) : null,
        el('span', { class: 'hofKarteText' }, [el('b', { text: f.titel }), el('span', { text: [f.hof_name, f.region].filter(Boolean).join(' · ') })])
      ]);
      teaserBox.appendChild(b);
      if (sichtbar.length > 1 || istAdmin) teaserBox.appendChild(el('button', { class: 'linkBtn', style: 'padding:.6rem 0 0', text: 'Alle Folgen (' + sichtbar.length + ')', onclick: function () { offen = null; window.go('hof'); } }));
    } else {
      teaserBox.appendChild(el('p', { class: 'subT', text: 'Köchinnen und Köche aus der Region kochen mit Produkten von Höfen und Lieferanten – gedreht direkt vor Ort. Die erste Folge ist in Arbeit.' }));
      teaserBox.appendChild(mitmachenKnopf());
      if (istAdmin) teaserBox.appendChild(el('button', { class: 'linkBtn', style: 'padding:.6rem 0 0', text: 'Folgen verwalten (Admin)', onclick: function () { offen = null; window.go('hof'); } }));
    }
  }
  function mitmachenKnopf() {
    return el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem;margin-top:.4rem', text: 'Du hast einen Hof? Mitmachen', onclick: function () {
      zaehle('hof_interesse');
      if (!N.session()) { say('Bitte zuerst anmelden, dann kannst du uns direkt schreiben'); N.zumKonto(); return; }
      N.sb.rpc('netcook_kontakt').then(function (r) {
        if (!r || r.error || !r.data || !window.NETCOOK_CHAT) { say('Kontakt gerade nicht möglich'); return; }
        if (r.data === N.session().user.id) { say('Du bist selbst der Betreiber'); return; }
        window.NETCOOK_CHAT.mit(r.data, 'Hallo! Ich habe Interesse an „Vom Hof in die Küche“. Mein Betrieb: ');
      });
    } });
  }

  /* ---------- Ansicht ---------- */
  function zeichnen() {
    clear(root);
    if (bearbeiten) { editor(); return; }
    if (offen) { folge(); return; }
    var kopf = el('div', { class: 'card pad' }, [
      el('h1', { class: 'secT', text: 'Vom Hof in die Küche' }),
      el('p', { class: 'subT', text: 'Köche aus der Region kochen mit Produkten von Höfen und Lieferanten – realistisch, direkt vor Ort. Zu jeder Folge gibt es das Rezept und den direkten Draht zum Hof.' })
    ]);
    if (istAdmin) kopf.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Neue Folge anlegen', onclick: function () { bearbeiten = { titel: '', kapitel: [{ titel: '', video: '' }], veroeffentlicht: false, reihenfolge: 0 }; zeichnen(); } }));
    root.appendChild(kopf);
    var sichtbar = folgen.filter(function (f) { return f.veroeffentlicht || istAdmin; });
    if (!sichtbar.length) { root.appendChild(el('div', { class: 'card pad' }, [el('p', { class: 'subT', text: 'Die erste Folge ist in Arbeit.' }), mitmachenKnopf()])); return; }
    var raster = el('div', { class: 'hofRaster' });
    sichtbar.forEach(function (f) {
      raster.appendChild(el('button', { class: 'hofKarte', onclick: function () { oeffnen(f.id); } }, [
        f.titelbild ? el('img', { src: bild(f.titelbild), alt: '', loading: 'lazy' }) : el('span', { class: 'hofPlatzhalter', text: 'Vom Hof in die Küche' }),
        el('span', { class: 'hofKarteText' }, [
          !f.veroeffentlicht ? el('span', { class: 'tg', text: 'Entwurf' }) : null,
          el('b', { text: f.titel }),
          el('span', { text: [f.hof_name, f.region].filter(Boolean).join(' · ') })
        ])
      ]));
    });
    root.appendChild(raster);
    root.appendChild(el('div', { class: 'card pad' }, [el('p', { class: 'subT', text: 'Du hast einen Hof oder bist Lieferant in Oberösterreich, Salzburg, Tirol oder Bayern?' }), mitmachenKnopf()]));
  }

  function folge() {
    var f = folgen.filter(function (x) { return x.id === offen; })[0];
    if (!f) { offen = null; zeichnen(); return; }
    var box = el('div', { class: 'card pad hofFolge' });
    root.appendChild(box);
    box.appendChild(el('button', { class: 'linkBtn', text: '← Alle Folgen', onclick: function () { offen = null; zeichnen(); history.replaceState(null, '', location.pathname); } }));
    if (!f.veroeffentlicht) box.appendChild(el('p', { class: 'tg', text: 'Entwurf – nur für Admins sichtbar' }));
    box.appendChild(el('h1', { class: 'secT', text: f.titel }));
    if (f.untertitel) box.appendChild(el('p', { class: 'subT', text: f.untertitel }));
    box.appendChild(el('p', { class: 'n2', text: [f.hof_name, f.region, f.koch ? 'Koch: ' + f.koch : ''].filter(Boolean).join(' · ') }));

    // Player mit Kapiteln – YouTube wird erst nach Antippen geladen
    var kapitel = (f.kapitel || []).filter(function (k) { return ytId(k.video); });
    var spieler = el('div', { class: 'hofSpieler' });
    box.appendChild(spieler);
    function vorschau(i) {
      clear(spieler);
      var k = kapitel[i];
      var start = el('button', { class: 'hofStart', 'aria-label': 'Video abspielen: ' + (k ? k.titel : f.titel) }, [
        f.titelbild ? el('img', { src: bild(f.titelbild), alt: '' }) : null,
        el('span', { class: 'hofPlay', 'aria-hidden': 'true', text: '▶' }),
        el('span', { class: 'hofDsgvo', text: 'Beim Abspielen wird YouTube geladen (Google). Mehr in der Datenschutzerklärung.' })
      ]);
      start.addEventListener('click', function () { abspielen(i); });
      spieler.appendChild(start);
    }
    function abspielen(i) {
      var k = kapitel[i]; if (!k) return;
      zaehle('hof_video');
      clear(spieler);
      spieler.appendChild(el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + ytId(k.video) + '?rel=0&modestbranding=1&playsinline=1&autoplay=1', title: k.titel || f.titel, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: 'allowfullscreen', loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin' }));
      Array.prototype.forEach.call(liste.children, function (c, j) { c.classList.toggle('an', j === i); });
    }
    if (kapitel.length) vorschau(0); else spieler.appendChild(el('p', { class: 'subT', text: 'Video folgt.' }));
    var liste = el('ol', { class: 'hofKapitel' });
    kapitel.forEach(function (k, i) {
      liste.appendChild(el('li', {}, [el('button', { type: 'button', onclick: function () { abspielen(i); } }, [el('span', { class: 'nr', text: String(i + 1) }), el('span', { text: k.titel || ('Kapitel ' + (i + 1)) }), k.dauer ? el('span', { class: 'dauer', text: k.dauer }) : null])]));
    });
    if (kapitel.length > 1) { box.appendChild(el('h2', { class: 'secT', style: 'font-size:1.15rem;margin-top:1rem', text: 'Kapitel' })); box.appendChild(liste); }
    if (f.beschreibung) box.appendChild(el('div', { class: 'bText', style: 'white-space:pre-line;margin-top:.8rem', text: f.beschreibung }));

    if (f.zutaten || f.zubereitung) {
      var r = el('div', { class: 'card pad' }, [el('h2', { class: 'secT', text: 'Das Rezept' })]);
      if (f.zutaten) { r.appendChild(el('h3', { class: 'hofH3', text: 'Zutaten' })); r.appendChild(el('div', { class: 'bText', style: 'white-space:pre-line', text: f.zutaten })); }
      if (f.zubereitung) { r.appendChild(el('h3', { class: 'hofH3', text: 'Zubereitung' })); r.appendChild(el('div', { class: 'bText', style: 'white-space:pre-line', text: f.zubereitung })); }
      if (window.NETCOOK_BUCH && f.zutaten) r.appendChild(el('button', { class: 'action', style: 'width:auto;padding:0 1.2rem', text: 'In Meine Rezepte speichern', onclick: function () {
        window.NETCOOK_BUCH.hinzufuegen({ name: f.titel, ing: f.zutaten || '', steps: (f.zubereitung || '') + '\n\nAus „Vom Hof in die Küche“ auf Netcook', restaurant: f.koch || '' }, []).then(function () { say('In Meine Rezepte gespeichert'); }, function () { say('Speichern fehlgeschlagen'); });
      } }));
      root.appendChild(r);
    }

    var l = f.lieferant && lieferanten[f.lieferant];
    var hof = el('div', { class: 'card pad' }, [el('h2', { class: 'secT', text: 'Der Hof' }), el('div', { class: 'n1' }, [(l && (l.betrieb || l.name)) || f.hof_name || 'Hof', ' ', l && l.gruendungspartner && window.NETCOOK_EINLADEN ? window.NETCOOK_EINLADEN.abzeichen() : null]), l && l.ort ? el('div', { class: 'n2', text: l.ort }) : (f.region ? el('div', { class: 'n2', text: f.region }) : null)]);
    var acts = el('div', { class: 'nzActs' });
    if (f.lieferant && window.NETCOOK_CHAT && N.session()) { var ck = window.NETCOOK_CHAT.knopf(f.lieferant, 'Hof anschreiben'); if (ck) acts.appendChild(ck); }
    if (f.lieferant && N.session()) acts.appendChild(el('button', { class: 'nzBtn', style: 'background:transparent;color:var(--green)', text: 'Sortiment ansehen', onclick: function () {
      window.go('shop'); var q = document.getElementById('pSuche'); if (q && l) { q.value = l.betrieb || l.name || ''; q.dispatchEvent(new Event('input')); }
    } }));
    if (!N.session()) acts.appendChild(el('button', { class: 'nzBtn', text: 'Anmelden, um den Hof zu kontaktieren', onclick: function () { N.zumKonto(); } }));
    hof.appendChild(acts);
    root.appendChild(hof);

    var teilen = el('button', { class: 'action', style: 'width:auto;padding:0 1.3rem', text: 'Folge teilen', onclick: function () {
      var url = 'https://www.netcook.de/?folge=' + f.id, text = 'Vom Hof in die Küche: ' + f.titel;
      if (navigator.share) navigator.share({ title: text, url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + url).then(function () { say('Link kopiert'); });
    } });
    var unten = el('div', { class: 'card pad', style: 'display:flex;gap:.5rem;flex-wrap:wrap' }, [teilen]);
    if (istAdmin) unten.appendChild(el('button', { class: 'action dark', style: 'width:auto;padding:0 1.3rem', text: 'Bearbeiten (Admin)', onclick: function () { bearbeiten = JSON.parse(JSON.stringify(f)); zeichnen(); } }));
    root.appendChild(unten);
  }

  /* ---------- Editor (nur Admins) ---------- */
  function editor() {
    var f = bearbeiten;
    var box = el('div', { class: 'card pad bForm' });
    root.appendChild(box);
    box.appendChild(el('button', { class: 'linkBtn', text: '← Abbrechen', onclick: function () { bearbeiten = null; zeichnen(); } }));
    box.appendChild(el('h1', { class: 'secT', text: f.id ? 'Folge bearbeiten' : 'Neue Folge' }));
    function feld(label, key, attrs, mehrzeilig) {
      var i = el(mehrzeilig ? 'textarea' : 'input', Object.assign({ class: 'bFeld', id: 'hf_' + key }, attrs || {}));
      i.value = f[key] || '';
      i.addEventListener('input', function () { f[key] = i.value; });
      box.appendChild(el('div', { class: 'bGruppe', style: 'margin-bottom:.6rem' }, [el('label', { for: 'hf_' + key, text: label }), i]));
    }
    feld('Titel', 'titel', { maxlength: '120', placeholder: 'z. B. Saibling vom Fischhof Huber' });
    feld('Untertitel', 'untertitel', { maxlength: '200' });
    feld('Hof / Betrieb', 'hof_name', { maxlength: '120' });
    feld('Region', 'region', { maxlength: '80', placeholder: 'z. B. Innviertel' });
    feld('Koch / Köchin', 'koch', { maxlength: '120', placeholder: 'Name, Restaurant' });
    // Lieferant aus dem Netzwerk verknüpfen
    var sel = el('select', { class: 'bFeld', id: 'hf_lieferant' }, [el('option', { value: '', text: '– kein Netcook-Lieferant –' })]);
    box.appendChild(el('div', { class: 'bGruppe', style: 'margin-bottom:.6rem' }, [el('label', { for: 'hf_lieferant', text: 'Verknüpfter Lieferant (für Chat und Sortiment)' }), sel]));
    N.sb.from('profiles').select('id,betrieb,name,ort').eq('rolle', 'lieferant').order('betrieb').limit(500).then(function (r) {
      ((r && r.data) || []).forEach(function (p) { var o = el('option', { value: p.id, text: (p.betrieb || p.name || 'Ohne Namen') + (p.ort ? ', ' + p.ort : '') }); if (f.lieferant === p.id) o.selected = true; sel.appendChild(o); });
    });
    sel.addEventListener('change', function () { f.lieferant = sel.value || null; });
    feld('Beschreibung', 'beschreibung', { rows: '4', maxlength: '4000' }, true);

    // Kapitel
    box.appendChild(el('h2', { class: 'secT', style: 'font-size:1.15rem', text: 'Kapitel (YouTube-Links)' }));
    box.appendChild(el('p', { class: 'subT', style: 'font-size:.82rem', text: 'Tipp: Videos auf YouTube als „Nicht gelistet“ hochladen, wenn sie nur hier zu sehen sein sollen.' }));
    var kapBox = el('div', {}); box.appendChild(kapBox);
    function kapZeichnen() {
      clear(kapBox);
      (f.kapitel = f.kapitel || []).forEach(function (k, i) {
        var t = el('input', { class: 'bFeld', placeholder: 'Kapitel ' + (i + 1) + ': Titel', maxlength: '80', 'aria-label': 'Titel Kapitel ' + (i + 1) }); t.value = k.titel || '';
        var v = el('input', { class: 'bFeld', placeholder: 'https://youtu.be/…', maxlength: '200', 'aria-label': 'Video Kapitel ' + (i + 1) }); v.value = k.video || '';
        var d = el('input', { class: 'bFeld', placeholder: 'Dauer, z. B. 4:30', maxlength: '10', style: 'width:7rem', 'aria-label': 'Dauer Kapitel ' + (i + 1) }); d.value = k.dauer || '';
        t.addEventListener('input', function () { k.titel = t.value; }); v.addEventListener('input', function () { k.video = v.value.trim(); }); d.addEventListener('input', function () { k.dauer = d.value.trim(); });
        kapBox.appendChild(el('div', { class: 'hofKapEdit' }, [t, v, el('div', { style: 'display:flex;gap:.5rem;align-items:center' }, [d,
          el('button', { class: 'kalkX', type: 'button', 'aria-label': 'Kapitel entfernen', text: '×', onclick: function () { f.kapitel.splice(i, 1); kapZeichnen(); } })])]));
      });
      kapBox.appendChild(el('button', { class: 'action', type: 'button', style: 'width:auto;padding:0 1.1rem', text: '+ Kapitel', onclick: function () { if (f.kapitel.length >= 30) return; f.kapitel.push({ titel: '', video: '' }); kapZeichnen(); } }));
    }
    kapZeichnen();

    box.appendChild(el('h2', { class: 'secT', style: 'font-size:1.15rem;margin-top:1rem', text: 'Rezept' }));
    feld('Zutaten (eine pro Zeile)', 'zutaten', { rows: '5', maxlength: '4000' }, true);
    feld('Zubereitung', 'zubereitung', { rows: '6', maxlength: '8000' }, true);

    // Titelbild
    box.appendChild(el('h2', { class: 'secT', style: 'font-size:1.15rem;margin-top:1rem', text: 'Titelbild' }));
    var vorschauBild = el('img', { class: 'hofEditBild', alt: '', src: f.titelbild ? bild(f.titelbild) : '' });
    if (!f.titelbild) vorschauBild.hidden = true;
    var datei = el('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    datei.addEventListener('change', function () { if (datei.files && datei.files[0]) hochladen(datei.files[0]); datei.value = ''; });
    box.appendChild(vorschauBild); box.appendChild(datei);
    box.appendChild(el('button', { class: 'action', type: 'button', style: 'width:auto;padding:0 1.1rem', text: 'Bild wählen', onclick: function () { datei.click(); } }));
    function hochladen(d) {
      verkleinern(d).then(function (blob) {
        var pfad = 'folgen/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '.jpg';
        return N.sb.storage.from(BUCKET).upload(pfad, blob, { contentType: 'image/jpeg' }).then(function (r) {
          if (r.error) throw r.error;
          f.titelbild = pfad; vorschauBild.src = bild(pfad); vorschauBild.hidden = false; say('Bild hochgeladen');
        });
      }).catch(function () { say('Hochladen fehlgeschlagen'); });
    }

    var pub = el('input', { type: 'checkbox', id: 'hf_pub' }); pub.checked = !!f.veroeffentlicht;
    pub.addEventListener('change', function () { f.veroeffentlicht = pub.checked; });
    box.appendChild(el('label', { for: 'hf_pub', class: 'haccpCheck', style: 'margin-top:.8rem' }, [pub, ' Veröffentlichen (für alle sichtbar)']));
    var sp = el('button', { class: 'action dark', text: 'Speichern', onclick: function () {
      if (!f.titel || f.titel.trim().length < 3) { say('Bitte einen Titel eingeben'); return; }
      var falsch = (f.kapitel || []).filter(function (k) { return k.video && !ytId(k.video); });
      if (falsch.length) { say('Ein Video-Link ist kein YouTube-Link'); return; }
      var row = { titel: f.titel.trim(), untertitel: f.untertitel || null, region: f.region || null, hof_name: f.hof_name || null, lieferant: f.lieferant || null, koch: f.koch || null,
        beschreibung: f.beschreibung || null, zutaten: f.zutaten || null, zubereitung: f.zubereitung || null, titelbild: f.titelbild || null, veroeffentlicht: !!f.veroeffentlicht,
        kapitel: (f.kapitel || []).filter(function (k) { return k.video; }).map(function (k) { return { titel: (k.titel || '').slice(0, 80), video: k.video.slice(0, 200), dauer: (k.dauer || '').slice(0, 10) }; }),
        updated_at: new Date().toISOString() };
      sp.disabled = true;
      (f.id ? N.sb.from('hof_folgen').update(row).eq('id', f.id).select().single() : N.sb.from('hof_folgen').insert(row).select().single()).then(function (r) {
        sp.disabled = false;
        if (r.error) { say('Speichern fehlgeschlagen'); return; }
        say(row.veroeffentlicht ? 'Gespeichert und veröffentlicht' : 'Als Entwurf gespeichert');
        bearbeiten = null; offen = (r.data && r.data.id) || f.id || null; laden();
      });
    } });
    box.appendChild(sp);
    if (f.id) box.appendChild(el('button', { class: 'action', style: 'color:#9B3B26', text: 'Folge löschen', onclick: function (ev) {
      var b = ev.currentTarget; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen? Nochmal tippen'; return; }
      N.sb.from('hof_folgen').delete().eq('id', f.id).then(function (r) {
        if (r.error) { say('Löschen fehlgeschlagen'); return; }
        if (f.titelbild) N.sb.storage.from(BUCKET).remove([f.titelbild]).then(function () {}, function () {});
        bearbeiten = null; offen = null; say('Folge gelöscht'); laden();
      });
    } }));
  }
  function verkleinern(d) {
    return new Promise(function (ok, nein) {
      var img = new Image(), url = URL.createObjectURL(d);
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : nein(new Error('bild')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); nein(new Error('bild')); };
      img.src = url;
    });
  }

  function oeffnen(id) {
    offen = id; bearbeiten = null; zaehle('hof_folge');
    if (!aktiv()) window.go('hof'); else zeichnen();
  }

  // Direktlink ?folge=<id>
  var direkt = (new URLSearchParams(location.search).get('folge') || '').replace(/[^a-f0-9-]/gi, '').slice(0, 36);

  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'hof') { if (geladen) zeichnen(); laden(); } });
  N.beiAnmeldung(function () {
    laden().then(function () {
      if (direkt) { var id = direkt; direkt = ''; if (folgen.some(function (f) { return f.id === id; })) oeffnen(id); }
    });
  });
})();
