/**
 * Frigate-NVR: letzte KI-Erkennungen (Personen, Autos …) für das Kamera-Board.
 *
 * Spricht die Frigate-HTTP-API direkt an (config.json → frigate):
 *   url     – z. B. http://192.168.1.10:5000 (interner Port ohne Login).
 *             Beim Frigate-Add-on in HA: Port 5000 in der Add-on-Konfiguration freigeben.
 *   labels  – nur diese Objekte (Standard: person, car)
 *   cameraMap – optional { "frigate_kamera": "camera.ha_entity" }, wenn die Namen abweichen
 *
 * Nur lesend; Bilder und Clips werden über das Backend durchgereicht, damit
 * die Tablets Frigate nicht direkt erreichen müssen.
 */

const CACHE_MS = 8000;
export const EVENT_ID = /^[A-Za-z0-9._-]{1,80}$/;

let deps = null; // { getConfig }
let cache = null; // { key, at, data }

export function frigateConfig() {
    const c = deps?.getConfig()?.frigate || {};
    const url = typeof c.url === 'string' ? c.url.trim().replace(/\/+$/, '') : '';
    return {
        enabled: c.enabled !== false && !!url,
        url,
        labels: Array.isArray(c.labels) && c.labels.length ? c.labels.map(String) : ['person', 'car'],
        cameraMap: c.cameraMap && typeof c.cameraMap === 'object' ? c.cameraMap : {},
    };
}

/** Frigate-Kameraname → HA-Entity (Frigate-Integration: camera.<name>). */
export function haEntityFor(camera, cameraMap = {}) {
    return cameraMap[camera] || `camera.${String(camera).toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
}

const SCORE = (e) => {
    const s = e.data?.top_score ?? e.top_score ?? e.data?.score ?? e.score;
    return typeof s === 'number' ? Math.round(s * 100) : null;
};

/** Frigate-Events vereinheitlichen (0.12 … 0.15: Score mal oben, mal unter data). */
export function normalizeEvents(events, cfg = {}) {
    if (!Array.isArray(events)) return [];
    return events
        .filter(e => e && typeof e.id === 'string' && EVENT_ID.test(e.id))
        .map(e => ({
            id: e.id,
            camera: e.camera || '?',
            entityId: haEntityFor(e.camera || '', cfg.cameraMap),
            label: e.label || '?',
            subLabel: Array.isArray(e.sub_label) ? e.sub_label[0] : (e.sub_label || null),
            score: SCORE(e),
            start: typeof e.start_time === 'number' ? Math.round(e.start_time * 1000) : null,
            end: typeof e.end_time === 'number' ? Math.round(e.end_time * 1000) : null,
            active: e.end_time === null || e.end_time === undefined,
            zones: Array.isArray(e.zones) ? e.zones : [],
            hasSnapshot: e.has_snapshot === true,
            hasClip: e.has_clip === true,
        }))
        .sort((a, b) => (b.start || 0) - (a.start || 0));
}

async function frigateFetch(path, { timeout = 10000, signal, headers } = {}) {
    const cfg = frigateConfig();
    if (!cfg.url) throw Object.assign(new Error('Frigate ist nicht eingerichtet (Admin → Lage-Index → Kamera-Board)'), { status: 404 });
    const controller = new AbortController();
    const t = timeout ? setTimeout(() => controller.abort(), timeout) : null;
    signal?.addEventListener('abort', () => controller.abort());
    try {
        const res = await fetch(`${cfg.url}${path}`, { signal: controller.signal, headers });
        if (!res.ok && res.status !== 206) throw Object.assign(new Error(`Frigate ${res.status}`), { status: res.status === 404 ? 404 : 502 });
        return { res, clearTimer: () => t && clearTimeout(t) };
    } catch (e) {
        if (t) clearTimeout(t);
        if (e.name === 'AbortError') throw Object.assign(new Error('Frigate antwortet nicht'), { status: 504 });
        if (!e.status) e.status = 502;
        throw e;
    }
}

export async function getEvents({ camera, label, limit = 40 } = {}) {
    const cfg = frigateConfig();
    if (!cfg.enabled) return { enabled: false, events: [] };
    const labels = label && cfg.labels.includes(label) ? [label] : cfg.labels;
    const n = Math.min(100, Math.max(1, Number(limit) || 40));
    const qs = new URLSearchParams({ limit: String(n), labels: labels.join(','), include_thumbnails: '0' });
    if (camera && /^[A-Za-z0-9_-]+$/.test(camera)) qs.set('cameras', camera);
    const key = qs.toString();
    if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) return cache.data;
    const { res, clearTimer } = await frigateFetch(`/api/events?${key}`);
    const body = await res.json();
    clearTimer();
    const data = { enabled: true, labels: cfg.labels, events: normalizeEvents(body, cfg), updatedAt: Date.now() };
    cache = { key, at: Date.now(), data };
    return data;
}

/** Bild/Clip eines Events durchreichen. kind: thumbnail | snapshot | clip */
export async function pipeMedia(id, kind, req, res) {
    if (!EVENT_ID.test(id)) return res.status(400).send('Ungültige Event-ID');
    const paths = {
        thumbnail: `/api/events/${id}/thumbnail.jpg`,
        snapshot: `/api/events/${id}/snapshot.jpg?bbox=1`,
        clip: `/api/events/${id}/clip.mp4`,
    };
    if (!paths[kind]) return res.status(400).send('Unbekannter Typ');
    const abort = new AbortController();
    req.on('close', () => abort.abort());
    try {
        // Clips: Range durchreichen, damit das Video spulbar ist
        const headers = kind === 'clip' && req.headers.range ? { Range: req.headers.range } : undefined;
        const { res: up, clearTimer } = await frigateFetch(paths[kind], { timeout: kind === 'clip' ? 20000 : 10000, signal: abort.signal, headers });
        clearTimer();
        res.status(up.status);
        for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
            const v = up.headers.get(h);
            if (v) res.set(h, v);
        }
        res.set('Cache-Control', kind === 'clip' ? 'no-store' : 'private, max-age=300');
        const { Readable } = await import('stream');
        const body = Readable.fromWeb(up.body);
        body.on('error', () => res.end());
        res.on('close', () => body.destroy());
        body.pipe(res);
    } catch (e) {
        if (!res.headersSent) res.status(e.status || 502).send(e.message);
    }
}

export async function checkConnection() {
    const { res, clearTimer } = await frigateFetch('/api/version', { timeout: 8000 });
    const v = (await res.text()).trim();
    clearTimer();
    return v.slice(0, 40);
}

export function initFrigate(d) {
    deps = d;
    cache = null;
}

export function resetCache() {
    cache = null;
}
