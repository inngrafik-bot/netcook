# NETCOOK · Aufgaben

Gemeinsame Aufgabenliste für Hermes, Claude und den Inhaber.
Regeln: Niemand pusht direkt auf `main`. Hermes arbeitet auf `hermes/...`, Claude auf `claude/...`.
Freigabe (Merge nach `main`) macht der Inhaber. Wer eine Aufgabe übernimmt, trägt sich ein und hakt sie nach dem Merge ab.

## Stand (Review 5.12.2026)

Die App besteht aus vier fast eigenständigen HTML-Seiten. `index.html` und `werkstatt.html` sind zu rund 80 % identisch (index = werkstatt + Netzwerk-Tab).
Alle Daten liegen nur im `localStorage` des jeweiligen Browsers. Es gibt kein Backend, keine Accounts und keinen Datenaustausch zwischen Nutzern.

## 1 · Kritisch (App hält nicht, was sie verspricht)

- [ ] **Netzwerk ist nur Attrappe.** Köche, Lieferanten und Q&A sind fest eingebaute Demo-Daten. „Anfrage senden“, „Nachricht“ und „Frage posten“ zeigen nur eine Meldung, es wird nichts verschickt. Vor jeder Veröffentlichung klar als Demo kennzeichnen oder ausblenden. — *Entscheidung Inhaber*
- [ ] **PWA/Offline funktioniert nicht.**
  - `index.html` und `werkstatt.html` binden weder Manifest noch Service Worker ein.
  - `pwa.html` verweist auf `manifest_netcook_white.json` und `sw_netcook_white.js`, die es nicht gibt.
  - `manifest.json` verweist auf `icons/culinara-*.png`, vorhanden sind `icons/netcook-*.png`.
  - `sw.js` precacht `NETCOOK_PWA.html` und `manifest_netcook_white.json` (gibt es nicht) → `install` schlägt fehl, Offline-Modus startet nie.
  — *Claude*
- [ ] **Alte Namen** „CULINARA“ in `sw.js` und Icon-Pfaden bereinigen. — *Claude (mit PWA-Fix)*

## 2 · Wichtig

- [ ] **Doppelter Code.** Gemeinsames CSS/JS in `app.css` / `app.js` auslagern, damit Fixes nicht viermal gemacht werden müssen. Klären, welche der vier Seiten überhaupt bleiben sollen. — *Entscheidung Inhaber, Umsetzung Claude*
- [ ] **Fotos im localStorage.** Die Galerie speichert Bilder im localStorage (Limit meist ca. 5 MB) → nach wenigen Fotos schlägt Speichern fehl. Auf IndexedDB umstellen oder Bilder vor dem Speichern verkleinern. — *Hermes*
- [ ] **XSS-Risiko in `onclick`-Strings.** `esc()` maskiert keine Anführungszeichen; sobald Namen von Nutzern kommen, lässt sich über `'` Code einschleusen. Event-Listener statt Inline-`onclick` verwenden. — *Claude*
- [ ] **Fachinhalte prüfen.** Demo-Texte wie die Q&A-Antwort zu „Degage“ sind inhaltlich fragwürdig. Vor Veröffentlichung von einer Köchin/einem Koch gegenlesen lassen. — *Inhaber*

## 3 · Später / Ideen

- [ ] Echtes Backend für Netzwerk (Accounts, Profile, Nachrichten) – erst nach Entscheidung über Zielgruppe und Geschäftsmodell.
- [ ] Deployment auf Vercel aus `main`.
- [ ] Unsplash-Bilder lokal ablegen oder per Unsplash-Lizenz korrekt nennen.

## Roadmap Netzwerk (Entscheidung Inhaber, 5.12.2026)

Markt: DACH-Raum von Beginn an. Preise der Lieferanten nur auf Anfrage.

- [x] 1 · Rollen Koch / Lieferant, Lieferantenprofil (Sortiment, Liefergebiet, Zertifikate, Website), Kontakt per WhatsApp-Link
- [x] 2 · Rezepte und Ideen veröffentlichen, mit Suche, Stichwörtern und Melden-Funktion (ab 3 Meldungen automatisch ausgeblendet; Meldungen im Supabase-Dashboard, Tabelle meldungen)
- [x] 3 · Produktkatalog der Lieferanten (Produkt, Einheit, Mindestmenge, Lieferzeit, Liefergebiet, „zuletzt aktualisiert“); Suche „Wer hat X?“ (Reiter Einkauf)
- [x] 4 · Anfrage an Lieferanten aus der Suche – vorerst per WhatsApp mit vorausgefüllter Nachricht
- [ ] Moderationsansicht für gemeldete Beiträge (statt Supabase-Dashboard)
- [ ] Lieferanten ohne WhatsApp: Anfrage per Mail über Server (Edge Function), damit keine Adressen offengelegt werden
- [ ] 5 · Eigener Chat nur bei nachgewiesenem Bedarf
- [ ] Vor Start: Impressum, Datenschutzerklärung (inkl. WhatsApp-Nummern), AVV mit Supabase, rechtliche Prüfung Vermittlerrolle
