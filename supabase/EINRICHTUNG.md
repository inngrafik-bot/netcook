# Supabase einrichten (einmalig, ca. 10 Minuten)

1. **Konto und Projekt anlegen:** supabase.com → Sign up → *New project*.
   Name `netcook`, Region **Central EU (Frankfurt)**, Datenbank-Passwort sicher im Passwort-Manager ablegen.
2. **Tabelle anlegen:** Im Projekt *SQL Editor* → *New query* → Inhalt von `supabase/schema.sql` einfügen → *Run*.
3. **Login-Links erlauben:** *Authentication → URL Configuration*
   - *Site URL*: die Adresse, unter der die App läuft (z.B. `https://netcook.de`).
   - *Redirect URLs*: dieselbe Adresse plus `/index.html` eintragen.
4. **Schlüssel eintragen:** *Project Settings → API*. `Project URL` und den **anon / publishable** Schlüssel in `js/config.js` eintragen.
   Den `service_role`- bzw. `secret`-Schlüssel nie ins Repo, nie in Telegram, nie an Hermes geben.
5. **E-Mails:** Der eingebaute Mailversand von Supabase ist nur für Tests gedacht (wenige Mails pro Stunde).
   Vor dem Start unter *Authentication → Emails → SMTP* einen eigenen Mailanbieter eintragen.

## Vor dem öffentlichen Start (DSGVO)

- Impressum und Datenschutzerklärung auf der Seite (Konto, Profil, Supabase als Auftragsverarbeiter, Serverstandort EU).
- Auftragsverarbeitungsvertrag (DPA) mit Supabase abschließen – im Dashboard unter *Legal Documents*.
- Löschmöglichkeit: Nutzer können ihr Profil leeren und unsichtbar machen; vollständiges Konto-Löschen auf Anfrage im Dashboard (*Authentication → Users*). Ein Selbstlösch-Knopf ist eine offene Aufgabe.
