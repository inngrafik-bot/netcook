/* NETCOOK · Slogan auf die Breite von „Netcook“
   Jede Zeile bekommt die Schriftgröße, mit der sie genau so breit ist wie der Schriftzug
   (gleiche Sperrung, keine Löcher zwischen den Buchstaben). */
(function () {
  'use strict';
  var name = document.querySelector('.markeName');
  var zeilen = document.querySelectorAll('.markeSlogan span');
  if (!name || !zeilen.length) return;
  var SPERRUNG = 0.06; // em

  function breiteVon(el) { var r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; }
  function anpassen() {
    if (!getComputedStyle(name).fontFamily) return;
    var text = name.firstChild && name.firstChild.nodeType === 3 ? name.firstChild : name; // nur der Schriftzug, ohne Beta-Kennzeichen
    var r0 = document.createRange(); r0.selectNodeContents(text); var ziel = r0.getBoundingClientRect().width;
    if (!ziel) return;
    zeilen.forEach(function (z) {
      var basis = 20;
      z.style.fontSize = basis + 'px'; z.style.letterSpacing = SPERRUNG + 'em'; z.style.marginRight = (-SPERRUNG) + 'em';
      var w = breiteVon(z) - SPERRUNG * basis; // Sperrung nach dem letzten Buchstaben zählt nicht
      var g = Math.max(9, Math.min(40, basis * ziel / w));
      z.style.fontSize = g.toFixed(2) + 'px';
    });
  }

  anpassen();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(anpassen);
  window.addEventListener('load', anpassen);
  var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(anpassen, 100); });
  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'start') setTimeout(anpassen, 0); });
  var zoom = document.getElementById('zoom'); if (zoom) zoom.addEventListener('click', function () { setTimeout(anpassen, 50); });
})();
