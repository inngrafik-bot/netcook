/* NETCOOK · Slogan im Blocksatz: jede Zeile genau so breit wie der Schriftzug „Netcook“ */
(function () {
  'use strict';
  var name = document.querySelector('.markeName');
  var zeilen = document.querySelectorAll('.markeSlogan span');
  if (!name || !zeilen.length) return;

  function anpassen() {
    var breite = name.getBoundingClientRect().width;
    if (!breite) return;
    // 1. Schriftgröße so wählen, dass die längste Zeile mit leichter Sperrung passt
    var basis = 13;
    zeilen.forEach(function (z) { z.style.fontSize = basis + 'px'; z.style.letterSpacing = '0px'; z.style.marginRight = '0px'; });
    var laengste = 0, n = 1;
    zeilen.forEach(function (z) { var w = z.getBoundingClientRect().width; if (w > laengste) { laengste = w; n = z.textContent.length; } });
    var groesse = basis * breite / (laengste + 0.08 * basis * (n - 1));
    groesse = Math.max(9, Math.min(18, groesse));
    // 2. Jede Zeile über die Sperrung auf die volle Breite bringen
    zeilen.forEach(function (z) {
      z.style.fontSize = groesse + 'px'; z.style.letterSpacing = '0px';
      var w = z.getBoundingClientRect().width, zeichen = z.textContent.length;
      var sp = zeichen > 1 ? (breite - w) / (zeichen - 1) : 0;
      z.style.letterSpacing = sp + 'px';
      z.style.marginRight = (-sp) + 'px'; // Sperrung nach dem letzten Buchstaben ausgleichen
    });
  }

  anpassen();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(anpassen);
  var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(anpassen, 100); });
  document.addEventListener('netcook:ansicht', function (e) { if (e.detail === 'start') setTimeout(anpassen, 0); });
  var zoom = document.getElementById('zoom'); if (zoom) zoom.addEventListener('click', function () { setTimeout(anpassen, 50); });
})();
