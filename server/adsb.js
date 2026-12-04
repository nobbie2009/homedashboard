/**
 * Freie ADS-B-Feeds (readsb/ADSBexchange-v2-Format) mit Ersatzquellen.
 *
 *   adsb.lol       – ohne Schlüssel ca. 500 Abrufe/Tag je IP; mit kostenlosem
 *                    Schlüssel (Header x-api-key) mehr
 *   adsb.fi        – opendata, privat/nicht-kommerziell, 1 Abruf/s; Fehler-
 *                    antworten zählen dort für eine IP-Sperre, deshalb Pause
 *   airplanes.live – seit 2026 nur noch für Feeder (sonst HTTP 403)
 *
 * Eine Quelle, die mit 403/429 antwortet, wird 30 Minuten übersprungen; die
 * zuletzt funktionierende Quelle wird zuerst gefragt.
 */
const UA = 'HomeDashboard/1.0 (+https://github.com/nobbie2009/homedashboard)';
const TIMEOUT_MS = 15000;
const BLOCK_MS = 30 * 60 * 1000;
const MIL_CACHE_MS = 60 * 1000;

export const MIL_SOURCES = [
    { key: 'adsb.lol', label: 'adsb.lol', url: 'https://api.adsb.lol/v2/mil', apiKey: true },
    { key: 'adsb.fi', label: 'adsb.fi', url: 'https://opendata.adsb.fi/api/v2/mil' },
    { key: 'airplanes.live', label: 'airplanes.live', url: 'https://api.airplanes.live/v2/mil' },
];

const blocked = new Map(); // key → bis wann überspringen
let lastGood = null;

export function aircraftList(data) {
    return Array.isArray(data?.ac) ? data.ac
        : Array.isArray(data?.aircraft) ? data.aircraft
        : Array.isArray(data) ? data
        : null;
}

/** Reihenfolge: zuletzt erfolgreiche zuerst, gesperrte ans Ende (nur wenn nichts anderes geht). */
export function orderSources(sources, { now = Date.now(), last = lastGood, blockedMap = blocked } = {}) {
    const isBlocked = (s) => (blockedMap.get(s.key) || 0) > now;
    return [...sources].sort((a, b) => (isBlocked(a) - isBlocked(b)) || ((b.key === last) - (a.key === last)));
}

export async function fetchFeed(url, { apiKey = null, timeout = TIMEOUT_MS } = {}) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeout);
    try {
        const headers = { Accept: 'application/json', 'User-Agent': UA };
        if (apiKey) headers['x-api-key'] = apiKey;
        const res = await fetch(url, { headers, signal: controller.signal });
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
        const list = aircraftList(await res.json());
        if (!list) throw new Error('unerwartete Antwort');
        return list;
    } catch (e) {
        if (e.name === 'AbortError') throw new Error('Zeitüberschreitung');
        throw e;
    } finally {
        clearTimeout(t);
    }
}

/**
 * Probiert Quellen der Reihe nach. `urlOf(source)` liefert die URL.
 * Ergebnis { list, source }; Fehler nennt alle Versuche.
 */
export async function tryFeeds(sources, urlOf, { apiKey = null, prefer = null } = {}) {
    const errors = [];
    const now = Date.now();
    for (const s of orderSources(sources, { last: prefer || lastGood })) {
        if ((blocked.get(s.key) || 0) > now && errors.length < sources.length - 1) {
            errors.push(`${s.label}: pausiert`);
            continue;
        }
        try {
            const list = await fetchFeed(urlOf(s), { apiKey: s.apiKey ? apiKey : null });
            lastGood = s.key;
            blocked.delete(s.key);
            return { list, source: s.label };
        } catch (e) {
            if ([401, 403, 429].includes(e.status)) blocked.set(s.key, Date.now() + BLOCK_MS);
            errors.push(`${s.label}: ${e.message}`);
        }
    }
    throw new Error(errors.join(' · '));
}

let milCache = null; // { at, data }
let milInflight = null;

/** Militärflugzeuge weltweit; Lage-Index und Board teilen sich einen Abruf pro Minute. */
export async function fetchMilitary({ apiKey = null } = {}) {
    if (milCache && Date.now() - milCache.at < MIL_CACHE_MS) return milCache.data;
    if (milInflight) return milInflight;
    milInflight = tryFeeds(MIL_SOURCES, s => s.url, { apiKey })
        .then(data => { milCache = { at: Date.now(), data }; return data; })
        .finally(() => { milInflight = null; });
    return milInflight;
}

/** Nur für Tests. */
export function _reset() {
    blocked.clear();
    lastGood = null;
    milCache = null;
}
