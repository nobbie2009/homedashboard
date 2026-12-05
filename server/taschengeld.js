/**
 * Taschengeld-App: liest die Übersicht der Kinder für die Dashboard-Kachel.
 *
 * Adresse und API-Schlüssel liegen NICHT in config.json (die bekommt jedes
 * freigegebene Gerät über GET /api/config), sondern in
 * server/data/taschengeld_credentials.json bzw. in den Umgebungsvariablen
 * TASCHENGELD_URL / TASCHENGELD_API_KEY. Der Schlüssel geht nie an den Browser.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CRED_PATH = path.join(__dirname, 'data', 'taschengeld_credentials.json');
const TIMEOUT_MS = 8000;

export const normalizeUrl = (u) => (u || '').trim().replace(/\/+$/, '');

function readStored() {
    try {
        return JSON.parse(fs.readFileSync(CRED_PATH, 'utf8'));
    } catch {
        return {};
    }
}

export function getCredentials() {
    const stored = readStored();
    return {
        url: normalizeUrl(process.env.TASCHENGELD_URL || stored.url),
        key: process.env.TASCHENGELD_API_KEY || stored.key || '',
        fromEnv: !!process.env.TASCHENGELD_API_KEY,
    };
}

export function saveCredentials({ url, key }) {
    const next = { ...readStored() };
    if (typeof url === 'string') next.url = normalizeUrl(url);
    if (typeof key === 'string' && key.trim()) next.key = key.trim();
    fs.mkdirSync(path.dirname(CRED_PATH), { recursive: true });
    fs.writeFileSync(CRED_PATH, JSON.stringify(next, null, 2), { mode: 0o600 });
}

export function credentialStatus() {
    const { url, key, fromEnv } = getCredentials();
    return { url, configured: !!(url && key), fromEnv };
}

async function getJson(base, key, apiPath, fetchFn) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const res = await fetchFn(`${base}/api/v1${apiPath}`, {
            headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
            signal: controller.signal,
        });
        if (res.status === 401) throw new Error('Der API-Schlüssel für Taschengeld ist ungültig.');
        if (!res.ok) throw new Error(`Taschengeld antwortet mit Fehler ${res.status}.`);
        return await res.json();
    } catch (e) {
        if (e.name === 'AbortError') throw new Error('Taschengeld antwortet nicht.');
        throw e;
    } finally {
        clearTimeout(t);
    }
}

/** Alle Kinder mit Kontoständen (Cent). Wirft, wenn ein Teil fehlschlägt – keine halben Daten. */
export async function fetchUebersicht(creds = getCredentials(), fetchFn = fetch) {
    const base = normalizeUrl(creds.url);
    if (!base || !creds.key) throw new Error('Taschengeld ist nicht eingerichtet.');
    const kinder = await getJson(base, creds.key, '/kinder', fetchFn);
    return Promise.all(kinder.map(async (k) => {
        const u = await getJson(base, creds.key, `/kinder/${k.id}/uebersicht`, fetchFn);
        return {
            id: k.id,
            name: u.name,
            bild: u.bild,
            verfuegbar: u.spass?.verfuegbar ?? 0,
            spass: u.spass?.stand ?? 0,
            offenerEingang: u.offenerEingang ?? 0,
            gebunden: u.gebunden ?? 0,
            gesamt: u.gesamt ?? 0,
            offeneAntraege: u.offeneAntraege ?? 0,
            sparziele: (u.sparziele || []).map(s => ({ name: s.name, bild: s.bild, stand: s.stand, ziel: s.ziel ?? null })),
        };
    }));
}
