/* NETCOOK · Angemeldet bleiben
   - erkennt, ob Netcook als App vom Home-Bildschirm, im Browser oder im Browser einer anderen App
     (WhatsApp, Instagram, Gmail …) läuft – dort hat jede App ihren eigenen Speicher
   - bittet den Browser, den Speicher nicht automatisch zu leeren (persist)
   - zählt anonym, wenn eine frühere Anmeldung auf diesem Gerät verloren ging (zur Fehlersuche)
   - zeigt passende Hinweise, wie man dauerhaft angemeldet bleibt */
(function () {
  'use strict';
  var N = window.NETCOOK;
  if (!N || !N.sb) return;
  var ua = navigator.userAgent || '';
  var istIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  var inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\/|Snapchat|musical_ly|TikTok|Twitter|LinkedInApp|Pinterest/i.test(ua);
  var kontext = standalone ? 'app' : (inApp ? 'inapp' : 'browser');
  var FLAG = 'netcook_war_angemeldet';
  var erster = true;

  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}

  function zaehle(e) { if (window.NETCOOK_MESSUNG) window.NETCOOK_MESSUNG.zaehle(e); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  var hinweis = el('div', { class: 'sitzungHinweis', hidden: 'hidden', role: 'note' });
  function einbauen() {
    var konto = document.getElementById('netzKonto');
    if (konto && hinweis.parentNode !== konto.parentNode) konto.parentNode.insertBefore(hinweis, konto.nextSibling);
  }

  function hinweisZeigen(angemeldet, verloren) {
    einbauen();
    while (hinweis.firstChild) hinweis.removeChild(hinweis.firstChild);
    var text = null;
    if (kontext === 'inapp') {
      text = ['Du hast Netcook in einer anderen App geöffnet (z. B. WhatsApp oder Instagram). Dort hat Netcook einen eigenen Speicher, und du musst dich oft neu anmelden. ',
        el('strong', { text: istIOS ? 'Tippe auf „In Safari öffnen“' : 'Öffne die Seite im Browser' }), istIOS ? ' und lege Netcook dort über Teilen → „Zum Home-Bildschirm“ ab.' : ' (Menü → „Im Browser öffnen“).'];
    } else if (kontext === 'browser' && istIOS) {
      text = ['Tipp: Leg Netcook auf den Home-Bildschirm (Teilen → „Zum Home-Bildschirm“) und melde dich dort ', el('strong', { text: 'einmal' }), ' an. Die App vom Home-Bildschirm und Safari haben getrennte Anmeldungen.'];
    } else if (verloren && !angemeldet) {
      text = ['Willkommen zurück! Mit einem Passwort geht die Anmeldung künftig schneller – du kannst es nach der Anmeldung im Konto festlegen.'];
    }
    if (!text || (angemeldet && kontext === 'browser' && !istIOS)) { hinweis.hidden = true; return; }
    if (angemeldet && kontext === 'browser') {
      try { if (localStorage.getItem('netcook_hinweis_homescreen') === 'weg') { hinweis.hidden = true; return; } } catch (e) {}
    }
    hinweis.appendChild(el('p', {}, text));
    if (angemeldet && kontext === 'browser') {
      var weg = el('button', { class: 'linkBtn', style: 'padding:.3rem 0 0', type: 'button', text: 'Ausblenden' });
      weg.addEventListener('click', function () { try { localStorage.setItem('netcook_hinweis_homescreen', 'weg'); } catch (e) {} hinweis.hidden = true; });
      hinweis.appendChild(weg);
    }
    hinweis.hidden = false;
  }

  N.beiAnmeldung(function (session) {
    var war = false; try { war = localStorage.getItem(FLAG) === '1'; } catch (e) {}
    if (erster) {
      erster = false;
      zaehle('start_' + kontext);
      if (!session && war) zaehle('sitzung_verloren_' + kontext);
    }
    if (session) { try { localStorage.setItem(FLAG, '1'); } catch (e) {} }
    hinweisZeigen(!!session, !session && war);
  });
  // Abmelden mit Absicht soll nicht als „verloren“ zählen
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.textContent === 'Abmelden') { try { localStorage.removeItem(FLAG); } catch (x) {} }
  }, true);

  window.NETCOOK_SITZUNG = { kontext: kontext };
})();
