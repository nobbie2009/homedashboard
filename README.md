# FamilyHub - Smart Home Dashboard

Ein modernes, webbasiertes Dashboard für die ganze Familie, optimiert für Touchscreens (z.B. Raspberry Pi an der Wand). Entwickelt mit React, Vite, Node.js und Docker.

![Dashboard Preview](docs/preview.png)

## 🌟 Features

### 🏠 Dashboard (Startseite)
- **Große Uhrzeitanzeige** für gute Lesbarkeit.
- **Wetter-Widget**: Integration des DWD (Deutscher Wetterdienst) mit Regenradar (GIF).
- **Müllkalender**: Anzeige der nächsten Abholtermine (ICS-Import).
- **Status-Icons**: Schnellübersicht für wichtige Informationen.

### 📅 Kalender
- **Google Kalender Integration**: Zeigt Termine mehrerer Kalender farbcodiert an.
- **Auto-Refresh**: Automatische Aktualisierung und Token-Management im Hintergrund.
- **Listenansicht**: Übersichtliche Darstellung der kommenden Termine.

### 🧹 Aufgaben (Chores)
- **Gamification für Kinder**: Kinder können Aufgaben erledigen und "Sterne" sammeln.
- **Konfigurierbar**: Aufgaben, Intervalle und Belohnungen (Sterne) sind einstellbar.
- **Eigene Ansicht**: Kindgerechte Oberfläche mit Avatar-Bildern.

### 📝 Notizen (Notion)
- **Notion Integration**: Anzeige von Notizen oder einer Familien-Pinnwand direkt aus Notion.

### 🏠 Smart Home & Kamera
- **Kamera-Stream**: Live-Bild einer Überwachungskamera.
- **Türspion-Popup**: Automatisches Fullscreen-Popup des Kamerabildes bei Klingeln (via Webhook).
- **Home Assistant**: Grundlegende Integration (iframe/Links möglich).

### ⚙️ Administration & Sicherheit
- **Admin-Oberfläche**: Passwortgeschützter Bereich für alle Einstellungen.
- **Geräte-Verwaltung**: Whitelist-System – Nur freigeschaltete Geräte (z.B. Tablets) erhalten Zugriff.
- **Backup & Restore**: Vollständige Sicherung der Konfiguration (inkl. Bilder) als JSON.
- **Docker**: Vollständig containerisiert für einfache Installation.

---

## 🚀 Installation (Docker)

Diese Anwendung ist für den Betrieb mit Docker & Docker Compose ausgelegt.

### Voraussetzungen
- Docker & Docker Compose installiert.
- Ein Google Cloud Projekt (für Kalender-Zugriff) mit `credentials.json`.

### Starten
1. Repository klonen.
2. `credentials.json` (von Google) in den Ordner `server/` legen (wird für den ersten Start benötigt).
3. Container starten:
```bash
docker-compose up -d --build
```
4. Zugriff über `http://<SERVER-IP>:80`.

---

## ⚙️ Konfiguration

Alle Einstellungen können bequem über das **Admin-Panel** (`/admin`) vorgenommen werden.
Das Standard-Passwort für den ersten Zugriff wird in den Server-Logs angezeigt oder kann in der `config.json` gesetzt werden.

### Wichtige Einstellungen:
- **Wetter**: Koordinaten (Latitude/Longitude) für DWD.
- **Kalender**: Auswahl der anzuzeigenden Google Kalender.
- **Kamera**: URL zum MJPEG-Stream oder Snapshot.

---

## 💰 Taschengeld

Anbindung an die selbst gehostete Taschengeld-App (Repo `taschengeld`).

- **Kachel „Taschengeld“** auf „Heute“: pro Kind das frei verfügbare Geld (Spaß-Konto) und das Ersparte; bei einem offenen Eingang blinkt „🔔 X € aufteilen!“. Tippen öffnet die App. Abschaltbar unter Admin → Ansicht.
- **Menüpunkt „Taschengeld“** (`/taschengeld`): die echte App eingebettet. Kinder melden sich mit Bild + PIN an, Eltern mit ihrer Eltern-PIN (nur im Heimnetz). Beim Verlassen der Seite (auch beim automatischen Sprung zu „Heute“ nach 3 Minuten) meldet das Dashboard ab; die App selbst meldet eingebettet nach 2 Minuten ohne Eingabe ab.
- **Weiterleitung:** nginx reicht `/tg/` an `http://192.168.178.183:3000/` durch (gleicher Ursprung, nötig für Anmeldung und Abmelden im iframe). Bei anderer IP `nginx.conf` anpassen. Nicht über tg.famjahn.de leiten, sonst gilt das Tablet nicht als Heimnetz.
- **Einrichtung:** In der Taschengeld-App im Elternbereich unter „Integrationen“ einen API-Schlüssel „Dashboard“ erzeugen und Eltern-PINs setzen. Dann Admin → Taschengeld: Adresse (`http://192.168.178.183:3000`) und Schlüssel eintragen, „Testen“. Der Schlüssel liegt nur auf dem Server (`server/data/taschengeld_credentials.json` oder `.env` `TASCHENGELD_URL`/`TASCHENGELD_API_KEY`).
- Tests: `node server/test/taschengeld.test.js`.

## 🛡️ Lage-Index

Eigener, **inoffizieller** Indikator für die Gefahr von außen (LAGE 5 normal … LAGE 1 akut). Der Button „LAGE x“ oben rechts im Header zeigt die Stufe farbig an und öffnet die vollständige Übersicht als Popup.

- **Amtliche Untergrenzen:** NINA für den Landkreis (ohne DWD/Hochwasser), MoWaS bundesweit, BfS-Strahlungsmessnetz. LAGE 1 ist nur hierüber erreichbar.
- **Indikatoren (je 0–3 Punkte):** Luft (Flugbereitschaft, AWACS/Tanker/Aufklärer über Europa via adsb.lol, Luftraum, Drohnen), Politik (Bundestag-Feeds und Sitzungskalender, NATO-News und Media Advisories, Krisenstab, Gipfel), Öffentlichkeit (Wikipedia-Abrufzahlen, Tagesschau-Eilmeldungen).
- **Alarm** (Standard ab LAGE 2): Popup auf allen Dashboards; bei aktivierter Alarmierung zusätzlich Web-Push und Home-Assistant-Aktionen (Jarvis-Ansage, LED blinkt rot, FritzFon-Rundruf, kritische Benachrichtigung).
- Einstellungen unter **Admin → Lage-Index**. Der Home-Assistant-Token liegt nur auf dem Server (`server/data/ha_credentials.json` oder `HOMEASSISTANT_URL`/`HOMEASSISTANT_TOKEN` in `.env`).
- Berechnung im Detail: `docs/superpowers/plans/2026-11-03-lage-index.md`, Tests: `node server/test/lage.test.js`.
- **Jarvis-Guardian:** Daneben zeigt „GUARDIAN x“ die Eskalationsstufe (0–5) des Jarvis-Guardian aus Home Assistant (nur lesend, alle 30 s bzw. sofort per SSE). Die Entity wird automatisch gesucht (Name enthält „guardian“/„eskalation“, Zustand 0–5) oder unter **Admin → Lage-Index → Jarvis-Guardian** gewählt. Das Popup zeigt Stufennamen (Normal, Früherkennung, Person am Auto, Verweilt, Dringend, ALARMFALL) mit „Wann“ und „Was passiert“ sowie den Modus (z. B. Nacht), falls eine Modus-Entity gefunden wird. Tests: `node server/test/guardian.test.js`.
- **Lage-Board** (Button „Board“ neben LAGE/GUARDIAN, Seite `/lage`): Kommandozentrale im Sci-Fi-Look mit großer Stufenanzeige 5→1, Indikator-Balken je Gruppe, **ODL-Karte** aller BfS-Sonden in Deutschland (µSv/h, farbcodiert, Umkreis ums Haus), **Militärluftlage Europa** (ADS-B: Flugbereitschaft, A400M/C-130J, AWACS/Tanker/Aufklärer, E-4B/E-6B, Notfall-Squawks, NATO-Ostflanke), Eilmeldungs-Ticker und Meldungslage (Tagesschau, Index-Treffer), amtliche NINA-Warnungen, Wikipedia-Suchinteresse mit Verlauf und Sensorstatus. Flugdaten werden auf dem Board minütlich, Nachrichten alle 3 Minuten aktualisiert. Die Seite bleibt als Dauer-Anzeige offen (kein Rücksprung nach 3 Minuten).
- **Kamera-Board** (Navigation „Kameras“, Seite `/cameras`): alle Kameras aus Home Assistant (über den HA-Kamera-Proxy; Standard-/Hochauflösung werden zusammengelegt, Wetterradar und Schnappschuss-Kameras ausgeblendet) mit Guardian-Stufe, Modus-Umschaltung, ALARMFALL auslösen/beenden, Flutlichtern, Sirenen und PTZ-Steuerkreuz im Vollbild. Sirene, ALARMFALL und Moduswechsel nur mit Admin-PIN; geschaltet werden ausschließlich automatisch erkannte Bedienelemente. Einstellungen unter **Admin → Lage-Index → Kamera-Board**. Tests: `node server/test/cameras.test.js`.
  - **Frigate-KI-Erkennungen:** Leiste mit den letzten Erkennungen (Person, Auto … mit Trefferquote, Zone, Kennzeichen), Badge „PERSON · JETZT“ auf der Kachel, Snapshot mit Markierung und Clip per Antippen. Braucht die Frigate-URL (interner API-Port 5000, beim HA-Add-on freigeben) unter Admin → Lage-Index → Kamera-Board. Tests: `node server/test/frigate.test.js`.
- **Lage-Board, Zusatzquellen** (nur Anzeige, nicht im Index): Netzfrequenz mit Zeigerinstrument (±0,1 Hz Abweichung, ±0,2 Hz kritisch), Pegelstände im Umkreis (PEGELONLINE, Bundeswasserstraßen: Saale, Werra …), Weltkarte mit Erdbeben ab M 4,5 (USGS) und GDACS-Katastrophen-Alarmen, Cyberlage (CERT-Bund-Warnungen „kritisch“/„hoch“ der letzten 24 h). Einstellungen unter Admin → Lage-Index → Lage-Board. Tests: `node server/test/lageExtras.test.js`.

---

### Kamera-Board: ausblenden und zusammenlegen

Unter Admin → Lage-Index → Kamera-Board lassen sich Kameras **nach Namen ausblenden**, samt Sirene, Licht und PTZ (Voreinstellung: „Aussen“). Außerdem lassen sich **doppelte Kameras zusammenlegen** (Voreinstellung: die Frigate-Klingel „Generic_ONVIF-001“ gehört zu „Front Door“). Liefert eine Kamera kein Bild, etwa weil Frigate hängt, nimmt die Kachel automatisch eine andere Quelle derselben Kamera, zum Beispiel den Reolink-Standardstream.

### Notfall-Checklisten (ABC / Kriegsfall / Ausweichen)

Seite `/notfall` (Button „Checklisten“ im Lage-Board, im LAGE-Alarm „Notfall-Checkliste öffnen“): Schnell-Checklisten für **ABC-Lage**, **Spannungs-/Verteidigungsfall** und **Haus verlassen**, auf den Haushalt zugeschnitten (Kinder, Katzen, Keller, Pool als Brauchwasser, DRK-Einsatz). Abhaken wird auf allen Geräten live synchronisiert (mit Gerät und Uhrzeit), Listen lassen sich ganz oder nur mit offenen Punkten auf dem Küchendrucker ausdrucken. Der Reiter **Unterkünfte & Notruf** zeigt Ausweichquartiere (mit Telefon und Route) sowie Notrufnummern und Sirenensignale. Bei passender Lage (Strahlung/ABC bzw. Stufe ≤ 2) wird die richtige Liste vorgeschlagen.

Reiter **Notvorrat**: Soll-Mengen nach der BBK-Checkliste (2 l Wasser und ca. 2 200 kcal je Person und Tag), hochgerechnet auf Erwachsene, Kinder, Katzen und Tage (direkt auf der Seite einstellbar, Kinder standardmäßig aus der Aufgaben-Konfiguration). Je Posten Bestand und Mindesthaltbarkeit (Monat) erfassen; Anzeige, für wie viele Tage Wasser, Essen und Katzenfutter reichen, Warnung bei ablaufendem MHD. Fehlendes lässt sich drucken oder per Knopf auf die Einkaufsliste (HA-Todo aus den Drucker-Einstellungen) setzen. Eigene Posten unter Admin → Lage-Index → Notfall-Checklisten.

**Automatischer Druck:** Steigt die Lage auf **Stufe 2 oder 1** oder wird ein **Spannungs-, Verteidigungs- oder Bündnisfall** erkannt, druckt der Küchendrucker sofort die komplette Notfallmappe: Kriegsfall, Ausweichen und ABC (bei ABC-Lage zuerst), jeweils mit Unterkünften und Notruf, dazu den fehlenden Notvorrat. So liegt alles auf Papier, falls später der Strom ausfällt. Bei weiterer Verschärfung (2 → 1, Spannungsfall oder ABC kommt hinzu) wird erneut gedruckt. Ist der Drucker gerade aus, wird bei jedem Lage-Abruf nachgedruckt, ohne Zettel doppelt zu drucken. **NINA-Bevölkerungswarnungen** werden ebenfalls gedruckt: Jede neue Warnung für die Region (ohne Wetter) und jede bundesweite Warnung kommt einmal einzeln aufs Papier, mit Volltext, Gebiet, Handlungsempfehlung und Absender, unabhängig von der Lage-Stufe. Testmeldungen werden übersprungen. In der Notfallmappe liegen alle aktuellen Warnungen als erster Zettel. Abschalten lässt sich das im Admin; von Hand geht es mit „Notfallmappe drucken“ auf der Seite.

Texte, Unterkünfte und Kontakte werden unter **Admin → Lage-Index → Notfall-Checklisten** gepflegt (Format: `## Abschnitt`, `- Punkt | Hinweis`). Die Inhalte orientieren sich an BBK/BfS-Empfehlungen; Anweisungen der Behörden gehen immer vor.

## 🔔 API & Webhooks

Das Dashboard bietet Schnittstellen für die Integration in Smart Home Systeme (z.B. Home Assistant).

### Türklingel Trigger
Zeigt das Kamera-Popup für 30 Sekunden auf allen verbundenen Dashboards an —
zuerst mit einem **frisch abgerufenen Snapshot** der Türklingel-Kamera, danach
optional als Live-Stream.

- **URL**: `http://<DASHBOARD-IP>:3001/api/webhook/doorbell`
- **Methods**: `POST` oder `GET`
- **Body**: `{}` (leer)

**Beispiel `curl`:**
```bash
curl -X POST http://192.168.1.100:3001/api/webhook/doorbell
```

**Beispiel Home Assistant (`configuration.yaml`):**
```yaml
rest_command:
  familyhub_doorbell:
    url: "http://192.168.1.100:3001/api/webhook/doorbell"
    method: POST
```

#### Reolink Türklingel einrichten

1. **Snapshot URL** (Admin → Externe Daten → Türklingel-Kamera):
   ```
   http://USER:PASS@<REOLINK-IP>/cgi-bin/api.cgi?cmd=Snap&channel=0
   ```
   Diese URL wird beim Klingeln direkt vom Backend geholt und sofort
   im Popup angezeigt — keine ffmpeg-Latenz.

2. **RTSP Stream URL** (optional, für Live-Bild im Popup):
   ```
   rtsp://USER:PASS@<REOLINK-IP>:554/h264Preview_01_main
   ```

3. **Klingel-Trigger über Home Assistant:**
   - Reolink Türklingel via Reolink- oder ONVIF-Integration in HA einbinden.
   - Automation auf das `binary_sensor.<...>_visitor` (oder ONVIF `event`) Event:
     ```yaml
     automation:
       - alias: "Türklingel → FamilyHub Popup"
         trigger:
           - platform: state
             entity_id: binary_sensor.reolink_doorbell_visitor
             to: "on"
         action:
           - service: rest_command.familyhub_doorbell
     ```

> Hinweis: Direkte HTTP-Webhooks aus der Reolink-Firmware sind je nach Modell
> nicht stabil verfügbar — der Umweg über Home Assistant ist robuster.

---

## ✈️ Flugradar

Zeigt Flugzeuge im Umkreis des Dashboard-Standorts — als kompakte Kachel auf dem
Dashboard und als eigene Seite mit Karte (Navigation → „Flugradar").

**Datenquelle:** Flightradar24 hat keine frei nutzbare API (nur kostenpflichtige
Business-Pläne), das Auslesen der Website ist per Nutzungsbedingungen untersagt.
Die Positionen kommen deshalb aus einem freien ADS-B-Community-Feed
(`adsb.lol`, Ersatz `adsb.fi` und `airplanes.live`) — keine Kosten. Fällt eine Quelle aus oder antwortet mit 403/429, wird sie 30 Minuten übersprungen und die nächste genutzt (auch für die Militärluftlage im Lage-Index). adsb.lol erlaubt ohne Schlüssel ca. 500 Abrufe pro Tag, airplanes.live ist seit 2026 nur noch für Feeder offen, adsb.fi nur für private, nicht-kommerzielle Nutzung. Für
Detailinfos verlinkt die Seite pro Flugzeug direkt auf flightradar24.com.

**Einstellungen** (Admin → Ansicht → Flugradar):

| Option | Bedeutung |
| --- | --- |
| Kachel anzeigen | Blendet die Flugradar-Kachel auf dem Dashboard ein/aus (Seite bleibt immer erreichbar) |
| Breiten-/Längengrad | Optional. Leer = der Wetter-Standort wird automatisch geokodiert |
| Umkreis | Radius in km (5–400, Standard 60) |
| Aktualisierung | Poll-Intervall der Anzeige in Sekunden (min. 10, Standard 20) |
| Datenquelle | `adsb.lol`, `adsb.fi` oder `airplanes.live` (bevorzugte Quelle, die anderen als Ersatz) |
| adsb.lol-API-Schlüssel | Optional, wird als `x-api-key` gesendet und hebt das Tageslimit an |

Der Abruf läuft über das Backend (`GET /api/flights`) und wird dort 30 Sekunden
gecached. Egal wie viele Tablets die Anzeige offen haben, der Feed sieht nur
einen Client — die Community-Feeds bitten um maximal einen Request pro Sekunde.
Fällt der Feed aus, zeigt das Dashboard die letzten bekannten Positionen mit dem
Hinweis „veraltet".

Abdeckung und Aktualität hängen von den ADS-B-Empfängern in der Umgebung ab. In
Deutschland ist die Abdeckung gut, sehr niedrig fliegende Maschinen und Flugzeuge
ohne ADS-B-Transponder (z.B. viele Segel- und Kleinflugzeuge) fehlen aber.

---

## 🖨️ Küchendrucker

Druckt Einkaufszettel und Terminliste auf dem Bluetooth-Thermodrucker
(Fichero 3561, 384 Punkte) am Küchen-Pi. Dort läuft `pocket-printer.service`
mit einer kleinen HTTP-API; das Backend reicht die Aufträge nur weiter.

**Buttons im Header:**

- **Einkaufszettel** (immer sichtbar) → `POST /api/printer/einkaufszettel` →
  Pi `POST /einkaufszettel` (HA-Todo-Liste, Vorgabe des Pi: EDEKA).
- **Termine drucken** (nur auf der Seite „Woche") → `POST /api/printer/termine`.
  In der laufenden Woche ab heute sieben Tage, sonst die angezeigte Woche Mo–So.
  Das Backend holt die Termine selbst aus Google, gruppiert sie nach Tag und
  schickt sie an den Pi.

Erfolg oder Fehler (Drucker aus, Bluetooth weg, …) erscheinen direkt unter dem
Button.

**Datenschutz:** Der Zettel liegt offen in der Küche, gedruckt werden nur
Uhrzeit, Titel und Kalendername – keine Beschreibung, kein Ort.

**Welche Kalender?** Admin → Kalender, Spalte **D**. Solange dort nichts gesetzt
ist, gilt die Sichtbarkeit in der Wochenansicht (Spalte V).

**Einstellungen** (Admin → Ansicht → Küchendrucker): Drucker-URL (Standard
`http://192.168.178.178:8765`, alternativ Umgebungsvariable `PRINTER_URL`),
HA-Todo-Entity, Überschrift, Buttons ein/aus, „Status prüfen".

**Pi-Endpunkt `/zettel`:** Die Terminliste geht an

```
POST /zettel  {"title": "Termine", "untertitel": "Mo 26.10. – So 01.11.",
               "zeilen": ["Mo 26.10.", "  09:30 Zahnarzt (Johanna)", "", ...],
               "kaestchen": false}
```

Gerendert werden soll sie wie `render_shopping_list()` (Kopf, Datum, Linie,
Zeilen mit Umbruch). Solange der Pi `/zettel` nicht kennt (HTTP 404), schickt das
Backend denselben Inhalt als vorab umbrochenen Text an `/text`.

---

## 🔓 Ausgesperrt? Gerät wieder freischalten

Wenn **alle** Geräte plötzlich „Zugriff verweigert" zeigen, ist die Geräteliste
(`server/data/devices.json`) verloren gegangen oder beschädigt. Ohne ein
freigegebenes Gerät kann kein anderes freigegeben werden — dafür gibt es drei Wege:

**1. Direkt am Sperrbildschirm (einfachster Weg)**

Unten auf „**Mit Admin-Passwort freischalten**" tippen, Gerätenamen und
Admin-Passwort eingeben. Das Gerät schaltet sich damit selbst frei.
Das Passwort ist `adminPassword` aus `server/data/config.json`
(alternativ `ADMIN_PASSWORD`, Standard: `1234`).

**2. Per CLI auf dem Server**

```bash
node server/approve-device.js
# im Docker-Container:
docker compose exec backend node /app/server/approve-device.js
```

**3. Per curl (Geräte-ID steht auf dem Sperrbildschirm)**

```bash
curl -X POST http://<server>:3001/api/auth/unlock \
  -H 'Content-Type: application/json' \
  -d '{"password":"<admin-passwort>","id":"<geraete-id>","name":"Tablet Küche"}'
```

### Beschädigte Geräteliste

Der Server schreibt `devices.json` atomar und legt vor jedem Schreibvorgang
`devices.json.bak` an. Ist die Datei beim Start unlesbar, wird automatisch aus
dem Backup wiederhergestellt; die kaputte Datei bleibt als `devices.json.corrupt`
liegen. Lässt sich gar nichts lesen, verweigert der Server **jeden Schreibzugriff**
auf die Datei (damit vorhandene Freigaben nicht überschrieben werden) und meldet
das auf dem Sperrbildschirm. In dem Fall Backup prüfen:

```bash
ls -l server/data/devices.json*
cp server/data/devices.json.bak server/data/devices.json   # ggf. wiederherstellen
```

---

## 📶 WLAN-Watchdog (Auto-Reconnect)

Wenn der Raspberry Pi zeitweise die WLAN-Verbindung verliert und sich nicht von alleine neu verbindet, kann der mitgelieferte Watchdog die Verbindung automatisch wiederherstellen.

Der Watchdog prüft alle 2 Minuten per `ping` (Gateway + öffentliche DNS-Server) ob das Netz erreichbar ist. Schlägt der Test fehl, läuft eine Eskalationskette:

1. WLAN-Interface kurz down/up (`nmcli device disconnect/connect`).
2. Wenn das nicht hilft: NetworkManager komplett neu starten.
3. Optional: Nach N aufeinanderfolgenden Fehlversuchen kompletten Reboot auslösen (Standard: aus).

### Installation

Wird automatisch via `install_kiosk.sh` angeboten. Manuelle Installation:

```bash
sudo ./scripts/wifi-watchdog/install.sh
```

### Status & Logs

```bash
systemctl status wifi-watchdog.timer
journalctl -u wifi-watchdog.service -f
```

### Konfiguration

`/etc/default/wifi-watchdog` (Interface, Ping-Ziele, Reboot-Schwelle).

---

## 🛠 Tech Stack

- **Frontend**: React, Vite, TailwindCSS, Lucide Icons
- **Backend**: Node.js, Express
- **Sicherheit**: Device-Fingerprinting, Local Network Only (empfohlen)
- **Daten**: JSON-File Storage (keine externe Datenbank nötig)

---

## Lizenz

[MIT](LICENSE)
