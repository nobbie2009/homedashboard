# Taschengeld im Home-Dashboard – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kachel „Taschengeld“ auf „Heute“ plus Menüpunkt „Taschengeld“, der die echte Taschengeld-App eingebettet zeigt.

**Architecture:** Der Dashboard-Server (Express, `server/index.js`) liest mit dem API-Schlüssel die Übersicht der Kinder und liefert sie zusammengefasst an die Kachel; der Schlüssel verlässt den Server nie. nginx reicht `/taschengeld/` an die App im Heimnetz durch, sodass das iframe denselben Ursprung hat wie das Dashboard (Cookie, Inaktivitäts-Erkennung, Abmelden).

**Tech Stack:** React 18 + Vite + Tailwind (Frontend), Node/Express ESM (Backend), nginx, Tests als einfache `node:assert`-Skripte (`node server/test/<name>.test.js`), Typprüfung `npx tsc --noEmit`.

**Spec:** `docs/superpowers/specs/2026-12-05-taschengeld-design.md`

## Global Constraints

- Die App-Änderungen (Unterpfad, Einbetten, Eltern-PIN, Auto-Logout) baut der Taschengeld-App-Thread im Repo `taschengeld`. Dieser Plan ändert nur `homedashboard`.
- API-Schlüssel und App-Adresse nie in `config.json` (geht an jedes Gerät über `GET /api/config`). Ablage: `server/data/taschengeld_credentials.json` (mode 0600) oder `.env` `TASCHENGELD_URL` / `TASCHENGELD_API_KEY`; der Schlüssel wird nie an den Browser zurückgegeben.
- App-API: Basis `<url>/api/v1`, `Authorization: Bearer <key>`, Beträge in ganzen Cent. Genutzt nur `GET /kinder` und `GET /kinder/:id/uebersicht`.
- nginx-Ziel der App: `http://192.168.178.183:3000/`, mit `X-Forwarded-For $remote_addr` (überschreiben, nicht anhängen).
- Abmelden: `POST /taschengeld/api/v1/logout` beim Verlassen der Seite `/taschengeld`.
- Kachel aktualisiert alle 60 s. Beträge deutsch formatiert (`12,50 €`).
- Texte auf Deutsch, kindgerecht.

## Review Focus

- App nicht erreichbar / Schlüssel ungültig (401): Kachel zeigt „Taschengeld nicht erreichbar“ statt leer oder Absturz → Test in Task 1 (`fetchUebersicht` wirft verständlichen Fehler, Route antwortet 502 mit `error`).
- Nicht eingerichtet (keine URL/kein Schlüssel): Kachel zeigt Hinweis „In Admin → Taschengeld einrichten“ → Test in Task 1 (Route 503, `configured:false`).
- Ein Kind schlägt fehl, das andere nicht: ganze Übersicht schlägt fehl, statt halbe Daten als vollständig zu zeigen → Test in Task 1.
- URL mit Schrägstrich am Ende (`https://tg.famjahn.de/`): kein `//api` → Test in Task 1.
- Inaktivität während Bedienung im iframe: kein Sprung nach „Heute“ → manueller Check in Task 4 (Aktivität im iframe setzt `lastActivity`).

---

### Task 1: Server-Modul und Routen

**Files:**
- Create: `server/taschengeld.js`
- Modify: `server/index.js` (Routen neben `/api/lage/ha`, ca. Zeile 2365)
- Test: `server/test/taschengeld.test.js`

**Interfaces:**
- Produces:
  - `getCredentials(): { url: string, key: string, fromEnv: boolean }` (URL ohne Schrägstrich am Ende)
  - `saveCredentials({ url?: string, key?: string }): void` (leerer `key` lässt den alten stehen)
  - `credentialStatus(): { url: string, configured: boolean, fromEnv: boolean }`
  - `fetchUebersicht(creds = getCredentials(), fetchFn = fetch): Promise<Kind[]>` mit
    `Kind = { id, name, bild, verfuegbar, spass, offenerEingang, gebunden, gesamt, offeneAntraege, sparziele: [{ name, bild, stand, ziel }] }` (Cent-Werte aus `uebersicht`; `verfuegbar = spass.verfuegbar`, `spass = spass.stand`)
  - Routen: `GET /api/taschengeld/uebersicht` → `200 { kinder: Kind[], stand: ISO }`, `503 { configured:false }` wenn nicht eingerichtet, `502 { error }` bei Fehler. `GET /api/taschengeld/zugang` → `credentialStatus()`. `POST /api/taschengeld/zugang` `{ url, key }` → `credentialStatus()`.
  - Server-Cache 30 s für `/uebersicht` (mehrere Tablets → eine Abfrage).

- [ ] **Step 1: Failing test** `server/test/taschengeld.test.js` mit gefälschtem `fetchFn`:
  - `fetchUebersicht({url:'https://x/', key:'k'}, fake)` ruft genau `https://x/api/v1/kinder` und `https://x/api/v1/kinder/2/uebersicht` mit Header `Authorization: Bearer k`; Ergebnis `[{ id:2, name:'A', bild:'🦊', verfuegbar:1450, spass:1800, offenerEingang:500, gebunden:8000, gesamt:11200, offeneAntraege:1, sparziele:[{name:'Fahrrad', bild:'🚲', stand:8000, ziel:25000}] }]` (Daten aus dem Beispiel in der KI-Anleitung).
  - Antwort 401 auf `/kinder` → `fetchUebersicht` wirft `Error` mit Text, der „Schlüssel“ enthält.
  - Zwei Kinder, zweites `uebersicht` liefert 500 → wirft (keine halbe Liste).
  - `ziel: null` bleibt `null`.
- [ ] **Step 2:** `node server/test/taschengeld.test.js` → FAIL (Modul fehlt).
- [ ] **Step 3:** `server/taschengeld.js` nach dem Muster von `server/homeassistant.js` (Credentials-Datei) implementieren; Timeout 8 s per `AbortController`; Fehlermeldung bei 401: „Der API-Schlüssel für Taschengeld ist ungültig.“
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Routen in `server/index.js` ergänzen (Import `* as taschengeld from './taschengeld.js'`), 30-s-Cache als Modul-Variable.
- [ ] **Step 6:** `node --check server/index.js` → keine Ausgabe.
- [ ] **Step 7: Commit** `Taschengeld: Server liest Kinder-Übersicht mit API-Schlüssel`

### Task 2: nginx durchreichen

**Files:**
- Modify: `nginx.conf`

- [ ] **Step 1:** Vor `location /` ergänzen:

```nginx
# Taschengeld-App (eigener Container im Heimnetz) unter gleichem Ursprung einbetten
location = /taschengeld { return 301 /taschengeld/; }
location /taschengeld/ {
    proxy_pass http://192.168.178.183:3000/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cookie_path / /taschengeld/;
}
```

- [ ] **Step 2:** `docker run --rm -v $PWD/nginx.conf:/etc/nginx/conf.d/default.conf:ro nginx:alpine nginx -t` → „syntax is ok“ (falls Docker fehlt: Syntax per Review prüfen und im Commit vermerken).
- [ ] **Step 3: Commit** `Taschengeld: nginx reicht /taschengeld/ an die App durch`

### Task 3: Kachel und Admin

**Files:**
- Create: `src/components/widgets/TaschengeldWidget.tsx`
- Create: `src/hooks/useTaschengeld.ts`
- Create: `src/pages/Admin/TaschengeldAdmin.tsx`
- Modify: `src/pages/Home/Home.tsx` (`BOTTOM_WIDGETS` + `visibility`)
- Modify: `src/pages/Admin/AdminSettings.tsx` (Kachel-Schalter in „Ansicht“, neuer Tab „Taschengeld“)
- Modify: `src/contexts/ConfigContext.tsx` (Typ `dashboard.widgets.taschengeld?: boolean`)

**Interfaces:**
- Consumes: `GET /api/taschengeld/uebersicht`, `GET/POST /api/taschengeld/zugang` (Task 1).
- Produces: `useTaschengeld(): { kinder: Kind[] | null, error: string | null, configured: boolean }` (Polling 60 s); `formatEuro(cent: number): string` in `src/utils/` (vorhandene Datei für Formatierung nutzen, falls es eine gibt).

- [ ] **Step 1:** `useTaschengeld` + `formatEuro` (`Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'})`).
- [ ] **Step 2:** `TaschengeldWidget`: Titel „Taschengeld“ im Stil von `ChoresWidget` (`widget-card …`); je Kind eine Zeile: Emoji groß, Name, `verfuegbar` groß und fett, darunter klein „Sparen X €“ (Summe `gebunden`). Bei `offenerEingang > 0` ein pulsierendes Badge `🔔 X € aufteilen!` (`animate-pulse`, Amber). Fehler: „Taschengeld nicht erreichbar“; nicht eingerichtet: „In Admin → Taschengeld einrichten“. Ganze Kachel ist ein Link auf `/taschengeld`.
- [ ] **Step 3:** In `Home.tsx` `{ key: 'taschengeld', weight: 2.0, render: () => <TaschengeldWidget /> }` und `taschengeld: config.dashboard?.widgets?.taschengeld !== false`; in Admin „Ansicht“ `{ id: 'taschengeld', label: 'Taschengeld' }`.
- [ ] **Step 4:** `TaschengeldAdmin`: Felder „Adresse der App“ (z. B. `http://192.168.178.183:3000`) und „API-Schlüssel“ (Passwortfeld, leer = unverändert), Status „eingerichtet / nicht eingerichtet / aus .env“, Knopf „Testen“ = `GET /api/taschengeld/uebersicht` und Anzahl Kinder anzeigen. Tab `{ id: 'taschengeld', label: 'Taschengeld', icon: PiggyBank }`.
- [ ] **Step 5:** `npx tsc --noEmit` → 0 Fehler; `npm run build` → erfolgreich.
- [ ] **Step 6: Commit** `Taschengeld: Kachel auf „Heute“ und Admin-Einstellungen`

### Task 4: Seite mit eingebetteter App

**Files:**
- Create: `src/pages/Taschengeld/TaschengeldView.tsx`
- Modify: `src/pages/index.tsx`, `src/App.tsx` (Route `taschengeld`), `src/components/layout/MainLayout.tsx` (Menüeintrag nach „Sterne“, Icon `PiggyBank`)

**Interfaces:**
- Consumes: `useKiosk().lastActivity` (MutableRefObject<number>).

- [ ] **Step 1:** `TaschengeldView`: Vollflächiges `<iframe src="/taschengeld/" title="Taschengeld" className="w-full h-full rounded-xl border-0 bg-white">`.
- [ ] **Step 2:** Aktivität durchreichen: im `onLoad` des iframes Listener für `pointerdown`, `touchstart`, `keydown`, `wheel` an `iframe.contentWindow` hängen, die `lastActivity.current = Date.now()` setzen; beim Unmount entfernen; in `try/catch` (falls nicht gleicher Ursprung, still ignorieren).
- [ ] **Step 3:** Abmelden beim Verlassen: im Cleanup von `useEffect` `navigator.sendBeacon('/taschengeld/api/v1/logout')` (Fallback `fetch(..., {method:'POST', keepalive:true, credentials:'same-origin'})`). Der vorhandene Idle-Sprung (3 min, `useIdleRedirect`) unmountet die Seite und löst damit das Abmelden aus.
- [ ] **Step 4:** `npx tsc --noEmit` und `npm run build` → erfolgreich.
- [ ] **Step 5:** Manueller Check mit Playwright gegen `npm run dev` + kleinen Stub-Server auf Port 3000 hinter einem Vite-Proxy `/taschengeld` (nur lokal, nicht committen): iframe lädt, Klick im iframe aktualisiert `lastActivity`, Verlassen der Seite schickt POST auf `/taschengeld/api/v1/logout`.
- [ ] **Step 6: Commit** `Taschengeld: Menüpunkt mit eingebetteter App, Abmelden beim Verlassen`

### Task 5: Doku und Auslieferung

**Files:**
- Modify: `README.md` (Abschnitt „💰 Taschengeld“: Kachel, Menüpunkt, Admin → Taschengeld, nginx-Ziel, Test `node server/test/taschengeld.test.js`)

- [ ] **Step 1:** README ergänzen, inklusive Ausrollen: (1) App-Update durch App-Thread abwarten, (2) in der App API-Schlüssel „Dashboard“ erzeugen und Eltern-PINs setzen, (3) Dashboard `./update.sh` bzw. `docker compose up -d --build`, (4) Admin → Taschengeld ausfüllen und „Testen“.
- [ ] **Step 2:** Alle Server-Tests: `for f in server/test/*.test.js; do node $f || echo FAIL $f; done` → kein FAIL.
- [ ] **Step 3: Commit**, Branch pushen, PR anlegen und laut CLAUDE.md direkt squash-mergen; Nobbie mitteilen, was auf dem Server noch auszurollen ist.
