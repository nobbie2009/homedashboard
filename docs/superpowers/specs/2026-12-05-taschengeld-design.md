# Taschengeld im Home-Dashboard – Design

Stand: 05.12.2026, von Nobbie im Projekt-Thread freigegeben.

## Warum

Die Kinder (7 und 9) sollen am Wand-Dashboard jederzeit sehen, wie viel Geld sie frei
verfügbar haben und ob ein Eingang aufgeteilt werden muss. Eltern und Kinder sollen am
Dashboard **alles** erledigen können, was sie sonst in der Taschengeld-App (Handy/Tablet)
machen – das Dashboard ersetzt für Eltern das Handy, für Kinder das Tablet.

## Ziele / Nicht-Ziele

- Ziel: Kachel auf „Heute“ mit Stand je Kind und auffälligem Hinweis bei offenem Eingang.
- Ziel: Volle Taschengeld-App im Dashboard (Kinder: Bild + PIN, Eltern: neue Eltern-PIN).
- Nicht-Ziel: Eltern- oder Kinderfunktionen im Dashboard nachbauen.
- Anti-Ziel: Kinder landen im Elternbereich (z. B. weil niemand abgemeldet hat) oder der
  API-Schlüssel ist im Browser der Tablets auslesbar.

## Lösungswege (betrachtet)

1. **App einbetten (gewählt).** Echte App im Dashboard, alles identisch, neue Funktionen
   automatisch mit dabei. Braucht kleine Änderungen in der App.
2. Alles im Dashboard nachbauen. Einheitlicher Look, aber API müsste um alle
   Elternfunktionen inkl. Freigaben wachsen; jede Funktion doppelt pflegen.
3. Mischform (Ausgaben/Freigaben nachbauen, Rest einbetten). Höchster Aufwand.

Nobbie hat Weg 1 gewählt, für Eltern und Kinder.

## Entscheidungen

### Dashboard (homedashboard)

- **Kachel „Taschengeld“** im unteren Kachel-Streifen von „Heute“ (Home.tsx,
  `BOTTOM_WIDGETS`), ein-/ausschaltbar wie die anderen (`dashboard.widgets.taschengeld`).
  Pro Kind: Bild, Name, Spaß **verfügbar** groß, Sparsumme klein. Bei
  `offenerEingang > 0` auffälliger, pulsierender Hinweis „X € aufteilen!“. Tipp → Seite
  „Taschengeld“. Aktualisierung alle 60 s.
- **Backend-Route** `GET /api/taschengeld/uebersicht` im Dashboard-Server: holt mit dem
  API-Schlüssel `GET /kinder` und je Kind `GET /kinder/:id/uebersicht` und liefert
  eine zusammengefasste Liste. Schlüssel und App-Adresse liegen nur auf dem Server
  (Admin-Einstellung, nicht im öffentlichen Config-Endpunkt; alternativ `.env`
  `TASCHENGELD_URL` / `TASCHENGELD_API_KEY`).
- **Menüpunkt „Taschengeld“** (`/taschengeld`): Vollbild-iframe auf `/taschengeld/`.
- **Durchreichen statt fremde Adresse:** nginx des Dashboards leitet `/taschengeld/` an
  die App im Heimnetz weiter (`http://192.168.178.183:3000/`). Dadurch ist die App
  **gleicher Ursprung** wie das Dashboard: Anmelde-Cookie funktioniert im iframe ohne
  Drittanbieter-Cookie-Probleme, und `frame-ancestors 'self'` reicht.
- **Inaktivität:** Weil gleicher Ursprung, hängt das Dashboard seine Aktivitäts-Erkennung
  auch an das iframe-Dokument, damit es nicht während der Bedienung zu „Heute“ springt.
  Beim Verlassen der Seite (Idle-Sprung nach 3 min oder Navigation) ruft das Dashboard
  `POST /taschengeld/api/v1/logout` – niemand bleibt angemeldet.

### Taschengeld-App (taschengeld)

Wird vom Taschengeld-App-Thread im Repo `taschengeld` gebaut und ausgerollt (Absprache 05.12.2026),
nicht in diesem Plan. Eltern-PIN-Anmeldung nur aus dem Heimnetz (192.168.178.0/24); dafür setzt
nginx des Dashboards `X-Forwarded-For $remote_addr`.

- **Unter Unterpfad lauffähig:** Web-App nutzt relative Pfade (Vite `base: './'`,
  API-Aufrufe `api/v1/...` relativ, Manifest/Icons/Service-Worker relativ). Direkt unter
  tg.famjahn.de funktioniert alles weiter wie bisher.
- **Einbetten nur vom eigenen Ursprung:** `frame-ancestors 'self'`,
  `X-Frame-Options: SAMEORIGIN` statt `DENY`.
- **Eltern-PIN:** Jeder Elternteil kann im Elternbereich eine 4-stellige PIN setzen.
  Anmeldeseite bietet neben E-Mail/Passwort die Anmeldung „Bild + PIN“ für Eltern, mit
  derselben Sperre nach Fehlversuchen wie bei Kindern (5 Fehlversuche → 15 min).
- **Automatische Abmeldung in der App** nach 2 min ohne Bedienung, wenn die App
  eingebettet läuft (`window.top !== window`) – zusätzliche Sicherung zum Dashboard.
- Die Dashboard-API (API-Schlüssel) bleibt wie sie ist; für Ausgaben ist keine
  Erweiterung mehr nötig, weil Eltern die echte App benutzen.

## Dem Bauenden überlassen

- Genaue Optik der Kachel im HUD/Dashboard-Stil, Fehlerzustand („Taschengeld nicht
  erreichbar“), Admin-Formular für Adresse + Schlüssel.
- Ob die Eltern-PIN-Anmeldung als eigener Reiter oder als „Eltern“-Bild in der
  Kinderauswahl erscheint.

## Ausrollen

1. Taschengeld-App aktualisieren (CT 116, `docker compose up -d --build`).
2. Im Elternbereich Eltern-PINs setzen und API-Schlüssel „Dashboard“ erzeugen.
3. Dashboard aktualisieren, im Admin Adresse + Schlüssel eintragen.
