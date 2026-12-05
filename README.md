# NETCOOK · Chef-Ausgabe

Koch-Netzwerk-App (PWA) mit:
- Lesemodus (barrierefrei, Zoom 21-32px)
- Rezept-System mit exakten Garmatrizen (Temperatur/Kern/Ausbeute)
- Wochenplaner mit automatischer Zutaten-Sammeln
- Koch-Timer + Kochnotizen
- Eigene Rezepte (offline)
- Foto-Galerie für eigene Gerichte
- Netzwerk: Köche (Profi/Hobby) + Lieferanten (Produkte, MOQ, Zertifikate) + Q&A
- Einkaufskorb mit Leeren/Bestell-Finish
- Service Worker + Offline-Funktion
- Auto-Update-Engine

## Framework
Vanilla JavaScript (kein React/Vue/etc.), reines HTML+CSS+JS in
selbst-enthaltenden Dateien. Kein Build-Step, kein Node nötig.

## Ordnerstruktur
- index.html ......... App (Netzwerk-Version, Kernauftritt)
- werkstatt.html ..... Werkstatt-Ansicht (Timer, Notizen, Rezepte, Fotos)
- lesedoku.html ...... Klassischer Lesemodus ohne Netzwerk-Tab
- pwa.html ........... PWA-Variante mit eigenem Storage
- manifest.json ...... PWA-Identität
- sw.js .............. Service Worker (Offline)
- icons/............. netcook-192.png, -512.png, -180.png

## Deploy
Statisch; kann überall laufen (Vercel, Netlify, GitHub Pages,
IONOS Webspace). Kein Build nötig – einfach index.html öffnen.

## Lizenz
Privat.
