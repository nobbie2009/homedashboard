/**
 * Zusatzquellen für das Lage-Board (nur Anzeige, fließen nicht in den Index):
 *   – Netzfrequenz (Stromnetz, Sollwert 50 Hz)
 *   – Pegelstände in der Nähe (PEGELONLINE, Bundeswasserstraßen)
 *   – Erdbeben (USGS) und Katastrophen-Alarme (GDACS)
 *   – Cyber-Warnungen (CERT-Bund / BSI Warn- und Informationsdienst)
 *
 * Die parse*-Funktionen sind rein und werden in server/test/lageExtras.test.js
 * geprüft; die Abrufe sind bewusst fehlertolerant (fehlende Felder → null).
 */
import { parseRss, distanceKm } from './lageSources.js';

const UA = 'FamilyHub-Dashboard/1.0 (Lage-Board)';
const TIMEOUT_MS = 20000;

async function get(url, { json = true, timeout = TIMEOUT_MS } = {}) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeout);
    try {
        const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : '*/*' }, signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return json ? await res.json() : await res.text();
    } catch (e) {
        if (e.name === 'AbortError') throw new Error('Zeitüberschreitung');
        throw e;
    } finally {
        clearTimeout(t);
    }
}

const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

// ---------------------------------------------------------------------------
// Netzfrequenz
// ---------------------------------------------------------------------------

/**
 * Quellen in Reihenfolge; die erste mit gültigem Wert zählt. {start}/{end}
 * werden durch ISO-Zeitpunkte der letzten Minuten ersetzt.
 */
export const GRID_SOURCES = [
    { label: 'Energy-Charts (Fraunhofer ISE)', url: 'https://api.energy-charts.info/frequency?region=DE&start={start}&end={end}' },
    { label: 'netzfrequenz.info', url: 'https://www.netzfrequenz.info/json/act.json' },
    { label: 'netzfrequenzmessung.de', url: 'https://www.netzfrequenzmessung.de:9081/frequenz02.xml' },
];
export const DEFAULT_GRID_URL = GRID_SOURCES[0].url;

/**
 * Frequenz aus beliebiger Antwort lesen: Zahl, JSON ({ frequency | f | value … })
 * oder Text/XML – die erste Zahl zwischen 45 und 55 Hz zählt.
 */
export function parseFrequency(body) {
    const ok = (n) => (n !== null && n >= 45 && n <= 55 ? Math.round(n * 1000) / 1000 : null);
    if (typeof body === 'number') return ok(body);
    // Zeitreihe (Energy-Charts: { unix_seconds: [...], data: [...] }) → jüngster gültiger Wert
    if (body && typeof body === 'object' && Array.isArray(body.data)) {
        for (let i = body.data.length - 1; i >= 0; i--) {
            const v = ok(num(body.data[i]));
            if (v !== null) return v;
        }
        return null;
    }
    if (Array.isArray(body)) {
        for (let i = body.length - 1; i >= 0; i--) {
            const v = parseFrequency(body[i]);
            if (v !== null) return v;
        }
        return null;
    }
    if (body && typeof body === 'object') {
        for (const k of ['frequency', 'frequenz', 'freq', 'f', 'value', 'hz', 'Hz']) {
            const v = ok(num(body[k]));
            if (v !== null) return v;
        }
        return parseFrequency(JSON.stringify(body));
    }
    const s = String(body ?? '');
    for (const m of s.matchAll(/(\d{2}[.,]\d{1,5})/g)) {
        const v = ok(num(m[1]));
        if (v !== null) return v;
    }
    return null;
}

/** Bewertung der Abweichung vom Sollwert 50 Hz (Regelband ±0,2 Hz). */
export function frequencyState(hz) {
    if (hz === null) return 'unknown';
    const d = Math.abs(hz - 50);
    if (d >= 0.2) return 'critical'; // Primärregelleistung ausgeschöpft
    if (d >= 0.1) return 'warn';
    return 'normal';
}

export function fillGridUrl(url, now = Date.now()) {
    const iso = (t) => new Date(t).toISOString().slice(0, 16) + 'Z';
    return url.replace('{start}', encodeURIComponent(iso(now - 15 * 60000))).replace('{end}', encodeURIComponent(iso(now + 60000)));
}

async function fetchOne(url) {
    const text = await get(fillGridUrl(url), { json: false, timeout: 8000 });
    let body = text;
    try { body = JSON.parse(text); } catch { /* Text/XML */ }
    const hz = parseFrequency(body);
    if (hz === null) throw new Error('keine Frequenz in der Antwort');
    return hz;
}

/**
 * Netzfrequenz holen: eigene URL (falls eingetragen) zuerst, dann die
 * eingebauten Quellen. Liefert { hz, source }; Fehler nennt alle Versuche.
 */
export async function fetchFrequency(customUrl) {
    const list = [
        ...(customUrl && !GRID_SOURCES.some(s => s.url === customUrl) ? [{ label: 'eigene Quelle', url: customUrl }] : []),
        ...GRID_SOURCES,
    ];
    const errors = [];
    for (const src of list) {
        try {
            return { hz: await fetchOne(src.url), source: src.label };
        } catch (e) {
            errors.push(`${src.label}: ${e.message}`);
        }
    }
    throw new Error(errors.join(' · '));
}

// ---------------------------------------------------------------------------
// Pegel (PEGELONLINE)
// ---------------------------------------------------------------------------

export function parsePegel(stations, home) {
    if (!Array.isArray(stations)) return [];
    const out = [];
    for (const s of stations) {
        const ts = (s.timeseries || []).find(t => t.shortname === 'W') || null;
        const m = ts?.currentMeasurement;
        if (!m || num(m.value) === null) continue;
        const lat = num(s.latitude);
        const lon = num(s.longitude);
        out.push({
            id: s.uuid || s.number || s.shortname,
            name: s.longname || s.shortname || '?',
            water: s.water?.longname || s.water?.shortname || '',
            lat, lon,
            distanceKm: home && lat !== null && lon !== null ? Math.round(distanceKm(home.lat, home.lon, lat, lon)) : null,
            value: num(m.value),
            unit: ts.unit || 'cm',
            trend: num(m.trend), // -1 fallend, 0 gleich, 1 steigend
            ts: m.timestamp ? Date.parse(m.timestamp) : null,
            // stateMnwMhw: low | normal | high | unknown …; stateNswHsw: normal | high (HSW = Höchster Schifffahrtswasserstand)
            state: m.stateMnwMhw || 'unknown',
            hsw: m.stateNswHsw === 'high',
        });
    }
    return out.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
}

export async function fetchPegel(home, radiusKm = 100) {
    const url = 'https://pegelonline.wsv.de/webservices/rest-api/v2/stations.json'
        + `?latitude=${home.lat}&longitude=${home.lon}&radius=${radiusKm}&includeTimeseries=true&includeCurrentMeasurement=true`;
    return parsePegel(await get(url), home);
}

// ---------------------------------------------------------------------------
// Erdbeben (USGS) und GDACS
// ---------------------------------------------------------------------------

export function parseQuakes(geo, home) {
    const out = [];
    for (const f of geo?.features || []) {
        const p = f.properties || {};
        const [lon, lat, depth] = f.geometry?.coordinates || [];
        if (num(lat) === null || num(lon) === null || num(p.mag) === null) continue;
        out.push({
            id: f.id || p.code || `${lat},${lon},${p.time}`,
            mag: Math.round(num(p.mag) * 10) / 10,
            place: p.place || p.title || '',
            time: num(p.time),
            depthKm: num(depth),
            lat: num(lat), lon: num(lon),
            alert: p.alert || null, // green | yellow | orange | red
            tsunami: p.tsunami === 1,
            url: p.url || null,
            distanceKm: home ? Math.round(distanceKm(home.lat, home.lon, num(lat), num(lon))) : null,
        });
    }
    return out.sort((a, b) => b.mag - a.mag);
}

export async function fetchQuakes(home) {
    return parseQuakes(await get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson'), home);
}

const GDACS_TYPES = { EQ: 'Erdbeben', TC: 'Wirbelsturm', FL: 'Überschwemmung', VO: 'Vulkan', DR: 'Dürre', WF: 'Waldbrand', TS: 'Tsunami' };

export function parseGdacs(geo) {
    const out = [];
    const seen = new Set();
    for (const f of geo?.features || []) {
        const p = f.properties || {};
        const c = f.geometry?.type === 'Point' ? f.geometry.coordinates : null;
        const key = `${p.eventtype}-${p.eventid}`;
        if (!c || seen.has(key)) continue;
        seen.add(key);
        const level = String(p.alertlevel || '').toLowerCase();
        out.push({
            id: key,
            type: p.eventtype || '?',
            typeLabel: GDACS_TYPES[p.eventtype] || p.eventtype || 'Ereignis',
            name: p.name || p.eventname || p.description || '',
            country: p.country || '',
            level: ['green', 'orange', 'red'].includes(level) ? level : 'green',
            from: p.fromdate ? Date.parse(p.fromdate) : null,
            severity: p.severitydata?.severitytext || null,
            current: p.iscurrent !== 'false' && p.iscurrent !== false,
            lat: num(c[1]), lon: num(c[0]),
            url: p.url?.report || p.url?.details || null,
        });
    }
    const rank = { red: 0, orange: 1, green: 2 };
    return out.filter(e => e.current).sort((a, b) => rank[a.level] - rank[b.level] || (b.from || 0) - (a.from || 0));
}

export async function fetchGdacs() {
    return parseGdacs(await get('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP', { timeout: 30000 }));
}

// ---------------------------------------------------------------------------
// Cyber (CERT-Bund WID)
// ---------------------------------------------------------------------------

const SEVERITIES = ['kritisch', 'hoch', 'mittel', 'niedrig'];

/** Einträge mit Risikostufe aus dem Titel („[UPDATE] [hoch] Produkt: …“). */
export function parseCyber(items) {
    return (items || []).map(i => {
        const title = String(i.title || '');
        const sev = SEVERITIES.find(s => new RegExp(`\\[${s}\\]`, 'i').test(title)) || null;
        return {
            title: title.replace(/\[(neu|update|kritisch|hoch|mittel|niedrig)\]\s*/gi, '').trim(),
            severity: sev,
            isNew: /\[neu\]/i.test(title),
            date: i.date || null,
            url: i.link || i.url || null,
        };
    });
}

export function cyberSummary(list, now = Date.now()) {
    const day = list.filter(i => !i.date || now - i.date < 24 * 3600000);
    const count = (s) => day.filter(i => i.severity === s).length;
    const rank = (s) => (s ? SEVERITIES.indexOf(s) : 9);
    return {
        last24h: day.length,
        kritisch: count('kritisch'),
        hoch: count('hoch'),
        top: [...list].sort((a, b) => rank(a.severity) - rank(b.severity) || (b.date || 0) - (a.date || 0)).slice(0, 8),
    };
}

export async function fetchCyber() {
    const xml = await get('https://wid.cert-bund.de/content/public/securityAdvisory/rss', { json: false });
    // parseRss erwartet <item> ohne Attribute (RDF-Feeds schreiben <item rdf:about="…">)
    return cyberSummary(parseCyber(parseRss(String(xml).replace(/<item\s[^>]*>/g, '<item>'))));
}
