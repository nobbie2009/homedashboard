/**
 * Kamera-Board: Außenkameras, Sirenen, Flutlichter, PTZ und Guardian-Steuerung
 * aus Home Assistant.
 *
 * Alles wird automatisch aus den HA-Zuständen erkannt und kann unter
 * config.json → cameraBoard angepasst werden:
 *   enabled       – Board aktiv (Standard: an)
 *   cameras       – feste Reihenfolge/Auswahl von camera.*-Entities; leer = automatisch
 *   hidden        – Entities, die nie angezeigt werden (Kameras und Bedienelemente)
 *   names         – eigene Anzeigenamen { "camera.x": "Einfahrt" }
 *   extraControls – weitere Entities als Bedienelement (light/switch/siren/script/button …)
 *   snapshotSec   – Aktualisierung der Kacheln in Sekunden (Standard 2)
 *   hiddenNames   – Kameras nach Namen ausblenden, samt Sirene/Licht/PTZ
 *                   (Standard: ["Aussen"] – Kamera in einer anderen Straße)
 *   merge         – doppelte Kameras zusammenlegen { "Generic_ONVIF-001": "Front Door" }
 *                   (Entity-ID oder Name → Name/Entity der Zielkamera)
 *   order         – Reihenfolge der Kacheln (Entity-IDs); neue Kameras hinten
 *   hiddenCams    – ausgeblendete Kacheln samt ihrer Varianten, Lichter, Sirenen und PTZ;
 *                   werden als hiddenCameras mitgeliefert, damit man sie wieder einblenden kann
 *   descriptions  – Erklärtexte für die Guardian-Knöpfe { "script.x": "Schaltet …" }
 *
 * Geschaltet werden ausschließlich Entities, die hier als Bedienelement erkannt
 * wurden. Sirenen und ALARMFALL brauchen die Admin-PIN.
 */
import * as ha from './homeassistant.js';

const CACHE_MS = 10 * 1000;

const EXCLUDE_CAMERA = /dwd|radar|weather|wetter|precipitation|niederschlag|snapshot|schnappsch/i;
const VARIANT = /\s*[-_ ]?\s*(standardauflösung|standardaufloesung|standard|hochauflösung|hochaufloesung|fluent|clear|sub|main|hd|sd)$/i;
const HD_VARIANT = /(hochauflösung|hochaufloesung|clear|main|hd)$/i;
const FLOOD = /flutlicht|floodlight|spotlight|scheinwerfer|strahler|flood/i;
const GUARDIAN_ACTION = /alarmfall|guardian/i;
const PTZ = /ptz|startposition/i;

export const DEFAULT_HIDDEN_NAMES = ['Aussen'];
// Frigate-Kamera der Klingel heißt in HA „Generic_ONVIF-001“
export const DEFAULT_MERGE = { 'Generic_ONVIF-001': 'Front Door' };

const nameOf = (s) => String(s?.attributes?.friendly_name || s?.entity_id || '').trim();

/** „Front Door Hochauflösung“ → „Front Door“ */
export function baseName(name) {
    return String(name || '').replace(VARIANT, '').trim() || String(name || '');
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();

/**
 * Kameras aus HA-Zuständen. Varianten derselben Kamera (Standard/Hoch) werden
 * zusammengelegt: Kachel = Standard, Vollbild = Hochauflösung.
 */
export function buildCameras(states, cfg = {}) {
    const hidden = new Set(cfg.hidden || []);
    const hiddenNames = new Set((cfg.hiddenNames ?? DEFAULT_HIDDEN_NAMES).map(norm));
    const names = cfg.names || {};
    const merge = new Map(Object.entries(cfg.merge ?? DEFAULT_MERGE).map(([k, v]) => [norm(k), v]));
    const cams = (Array.isArray(states) ? states : [])
        .filter(s => s?.entity_id?.startsWith('camera.'))
        .filter(s => !hidden.has(s.entity_id) && !hiddenNames.has(norm(baseName(nameOf(s)))));
    const byEntity = new Map(cams.map(s => [s.entity_id, s]));
    // Gruppenschlüssel: zusammengelegte Kameras landen bei ihrer Zielkamera
    const keyOf = (s) => {
        const target = merge.get(norm(s.entity_id)) ?? merge.get(norm(nameOf(s))) ?? merge.get(norm(baseName(nameOf(s))));
        if (target) return norm(baseName(byEntity.has(target) ? nameOf(byEntity.get(target)) : target));
        return norm(baseName(nameOf(s)));
    };

    const explicit = Array.isArray(cfg.cameras) && cfg.cameras.length ? cfg.cameras : null;

    const groups = new Map();
    for (const s of cams) {
        if (!explicit && EXCLUDE_CAMERA.test(`${s.entity_id} ${nameOf(s)}`)) continue;
        if (explicit && !explicit.includes(s.entity_id)) continue;
        const key = explicit ? s.entity_id : keyOf(s);
        const g = groups.get(key) || { variants: [] };
        g.variants.push(s);
        groups.set(key, g);
    }

    const list = [];
    for (const [key, g] of groups) {
        const hd = g.variants.find(v => HD_VARIANT.test(nameOf(v)));
        const isMerged = (v) => keyOf(v) !== norm(baseName(nameOf(v)));
        // Kachel: bevorzugt die Kamera ohne Zusatz (z. B. Frigate-Kamera mit KI-Erkennung), dann „Standard“;
        // nicht erreichbare Varianten und zusammengelegte Fremdnamen nur, wenn nichts anderes da ist
        const rest = g.variants.filter(v => v !== hd);
        const rank = (v) => (v.state === 'unavailable' ? 4 : 0) + (isMerged(v) ? 2 : 0) + (baseName(nameOf(v)) === nameOf(v) ? 0 : 1);
        const main = [...rest].sort((a, b) => rank(a) - rank(b))[0] || g.variants[0];
        // Ersatzquellen, falls das Bild der Hauptquelle nicht kommt (z. B. Frigate hängt)
        const fallbacks = g.variants.filter(v => v !== main && v.state !== 'unavailable')
            .sort((a, b) => (a === hd) - (b === hd) || rank(a) - rank(b)).map(v => v.entity_id);
        const named = g.variants.find(v => !isMerged(v)) || main;
        list.push({
            entityId: main.entity_id,
            hdEntityId: hd && hd !== main ? hd.entity_id : null,
            fallbacks,
            name: names[main.entity_id] || (explicit ? baseName(nameOf(main)) : baseName(nameOf(named))) || key,
            state: main.state,
            available: main.state !== 'unavailable',
            recording: main.state === 'recording',
        });
    }

    if (explicit) {
        list.sort((a, b) => explicit.indexOf(a.entityId) - explicit.indexOf(b.entityId));
    } else {
        // verfügbare zuerst, dann alphabetisch
        list.sort((a, b) => (b.available - a.available) || a.name.localeCompare(b.name, 'de'));
    }
    // Eigene Reihenfolge: genannte Kacheln zuerst in dieser Folge, der Rest dahinter
    const order = Array.isArray(cfg.order) ? cfg.order : [];
    if (order.length) {
        const pos = (c) => {
            const ids = [c.entityId, c.hdEntityId, ...(c.fallbacks || [])];
            const i = Math.min(...ids.map(id => order.indexOf(id)).filter(i => i >= 0));
            return Number.isFinite(i) ? i : Infinity;
        };
        list.sort((a, b) => {
            const pa = pos(a), pb = pos(b);
            return pa === pb ? 0 : pa - pb;
        });
    }
    return list;
}

/** Teilt die Kacheln in sichtbare und ausgeblendete (hiddenCams trifft jede Variante). */
export function splitHidden(cameras, hiddenCams = []) {
    const hidden = new Set(hiddenCams);
    const isHidden = (c) => [c.entityId, c.hdEntityId, ...(c.fallbacks || [])].some(id => id && hidden.has(id));
    return { visible: cameras.filter(c => !isHidden(c)), hidden: cameras.filter(isHidden) };
}

// Erklärtexte für Guardian-Knöpfe, wenn das Skript keine Beschreibung hat
const ACTION_HINTS = [
    [/(alarmfall|alarm).*(beend|stop|aus\b|reset|ende)|(beend|stop|reset).*(alarmfall|alarm)/i, 'Beendet den Alarmfall: Lichter wieder aus, Guardian zurück auf normal.'],
    [/alarmfall|panik|panic/i, 'Sofort ALARMFALL: alle Flutlichter, Scheinwerfer und Hauslichter an, bis er beendet wird.'],
    [/(stufe|level).*(reset|zurück|0)|reset|zurücksetzen/i, 'Setzt die Guardian-Stufe zurück auf 0 (normal).'],
    [/test/i, 'Probelauf: prüft die Meldekette, ohne echten Alarm.'],
    [/licht|light|flut/i, 'Schaltet die Außenbeleuchtung.'],
    [/(stumm|mute|ruhe|pause)/i, 'Pausiert die Guardian-Meldungen für eine Weile.'],
];

export function describeAction(entityId, name, attrDescription) {
    if (attrDescription && String(attrDescription).trim()) return String(attrDescription).trim();
    const text = `${entityId} ${name}`;
    return ACTION_HINTS.find(([re]) => re.test(text))?.[1] || '';
}

const PTZ_DIRS = [
    ['left', /links|left/i],
    ['right', /rechts|right/i],
    ['up', /aufwärts|aufwaerts|hoch\b|up\b/i],
    ['down', /abwärts|abwaerts|runter|down\b/i],
    ['stop', /stopp|stop/i],
    ['home', /gehe zu startposition|go to home|home position|startposition anfahren/i],
];

/** Kamera passend zu einem Bedienelement („Aussen PTZ links“ → Kamera „Aussen“). */
function matchCamera(cameras, name) {
    const n = norm(name);
    let best = null;
    for (const c of cameras) {
        const b = norm(baseName(c.name));
        if (b && (n === b || n.startsWith(`${b} `)) && (!best || b.length > norm(best.name).length)) best = c;
    }
    return best;
}

/** Bedienelemente aus HA-Zuständen. */
export function buildControls(states, cameras, cfg = {}, guardianModeEntityId = null) {
    const hidden = new Set(cfg.hidden || []);
    const names = cfg.names || {};
    const extra = new Set(cfg.extraControls || []);
    const hiddenNames = (cfg.hiddenNames ?? DEFAULT_HIDDEN_NAMES).map(norm).filter(Boolean);
    const ofHiddenCam = (s) => { const n = norm(nameOf(s)); return hiddenNames.some(h => n === h || n.startsWith(`${h} `)); };
    const all = (Array.isArray(states) ? states : []).filter(s => s?.entity_id && !hidden.has(s.entity_id) && !ofHiddenCam(s));
    const label = (s) => names[s.entity_id] || nameOf(s);
    const descriptions = cfg.descriptions || {};
    const domainOf = (s) => s.entity_id.split('.')[0];

    const sirens = [];
    const lights = [];
    const actions = [];
    const ptz = {}; // cameraEntityId → { left: entityId, … }
    let mode = null;

    for (const s of all) {
        const d = domainOf(s);
        const n = nameOf(s);
        const isExtra = extra.has(s.entity_id);
        if (d === 'siren') {
            const cam = matchCamera(cameras, n);
            sirens.push({ entityId: s.entity_id, name: label(s), state: s.state, available: s.state !== 'unavailable', camera: cam?.entityId || null, critical: true });
        } else if ((d === 'light' || d === 'switch') && (FLOOD.test(`${s.entity_id} ${n}`) || isExtra)) {
            const cam = matchCamera(cameras, n);
            lights.push({ entityId: s.entity_id, name: label(s), state: s.state, available: s.state !== 'unavailable', camera: cam?.entityId || null });
        } else if (d === 'button' && PTZ.test(n) && !/calibrat|kalibr|setze|set current|als startposition/i.test(n)) {
            const cam = matchCamera(cameras, n);
            const dir = PTZ_DIRS.find(([, re]) => re.test(n.replace(/ptz/i, '')))?.[0];
            if (cam && dir && s.state !== 'unavailable') (ptz[cam.entityId] ||= {})[dir] = s.entity_id;
        } else if (['script', 'button', 'input_button'].includes(d) && (GUARDIAN_ACTION.test(`${s.entity_id} ${n}`) || isExtra)) {
            const critical = /alarmfall|alarm|sirene|siren|panik|panic/i.test(`${s.entity_id} ${n}`) && !/beend|stop|aus\b|reset|end/i.test(n);
            actions.push({
                entityId: s.entity_id, name: label(s), domain: d, available: s.state !== 'unavailable', critical,
                description: descriptions[s.entity_id] || describeAction(s.entity_id, n, s.attributes?.description),
            });
        } else if (isExtra && ['light', 'switch', 'input_boolean', 'fan'].includes(d)) {
            lights.push({ entityId: s.entity_id, name: label(s), state: s.state, available: s.state !== 'unavailable', camera: null });
        }
        if (guardianModeEntityId && s.entity_id === guardianModeEntityId && ['input_select', 'select'].includes(d)) {
            mode = {
                entityId: s.entity_id,
                name: label(s),
                state: s.state,
                options: Array.isArray(s.attributes?.options) ? s.attributes.options : [],
            };
        }
    }
    const byName = (a, b) => a.name.localeCompare(b.name, 'de');
    return { sirens: sirens.sort(byName), lights: lights.sort(byName), actions: actions.sort(byName), ptz, mode };
}

/** Welcher HA-Dienst gehört zu Entity + Bedienung? null = nicht erlaubt. */
export function serviceFor(entityId, op) {
    const d = String(entityId).split('.')[0];
    if (d === 'siren' && ['on', 'off'].includes(op)) return `siren.turn_${op}`;
    if (['light', 'switch', 'input_boolean', 'fan'].includes(d) && ['on', 'off', 'toggle'].includes(op)) return op === 'toggle' ? `${d}.toggle` : `${d}.turn_${op}`;
    if (d === 'button' && op === 'press') return 'button.press';
    if (d === 'input_button' && op === 'press') return 'input_button.press';
    if (d === 'script' && op === 'press') return 'script.turn_on';
    if (['input_select', 'select'].includes(d) && op === 'select') return `${d}.select_option`;
    return null;
}

/** Braucht diese Bedienung die PIN? */
export function needsPin(control, op) {
    if (!control) return true;
    if (control.kind === 'siren') return op === 'on';
    if (control.kind === 'action') return control.critical === true;
    if (control.kind === 'mode') return true;
    return false;
}

// ---------------------------------------------------------------------------
// Dienst
// ---------------------------------------------------------------------------

let deps = null; // { getConfig, getGuardian, refreshGuardian }
let cache = null; // { at, data }

export function boardConfig() {
    const c = deps?.getConfig()?.cameraBoard || {};
    return {
        enabled: c.enabled !== false,
        cameras: Array.isArray(c.cameras) ? c.cameras.filter(x => typeof x === 'string') : [],
        hidden: Array.isArray(c.hidden) ? c.hidden : [],
        names: c.names && typeof c.names === 'object' ? c.names : {},
        extraControls: Array.isArray(c.extraControls) ? c.extraControls : [],
        snapshotSec: Math.min(30, Math.max(1, Number(c.snapshotSec) || 2)),
        hiddenNames: Array.isArray(c.hiddenNames) ? c.hiddenNames.filter(x => typeof x === 'string') : undefined,
        merge: c.merge && typeof c.merge === 'object' ? c.merge : undefined,
        order: Array.isArray(c.order) ? c.order.filter(x => typeof x === 'string') : [],
        hiddenCams: Array.isArray(c.hiddenCams) ? c.hiddenCams.filter(x => typeof x === 'string') : [],
        descriptions: c.descriptions && typeof c.descriptions === 'object' ? c.descriptions : {},
    };
}

/** Lichter, Sirenen und PTZ ausgeblendeter Kameras verschwinden mit. */
export function dropHiddenControls(controls, hiddenCameras) {
    const ids = new Set(hiddenCameras.map(c => c.entityId));
    if (!ids.size) return controls;
    const ptz = Object.fromEntries(Object.entries(controls.ptz).filter(([cam]) => !ids.has(cam)));
    return {
        ...controls,
        lights: controls.lights.filter(l => !ids.has(l.camera)),
        sirens: controls.sirens.filter(x => !ids.has(x.camera)),
        ptz,
    };
}

export async function getBoard(force = false) {
    const cfg = boardConfig();
    if (!ha.credentialStatus().configured) {
        return { enabled: cfg.enabled, haConfigured: false, cameras: [], controls: { sirens: [], lights: [], actions: [], ptz: {}, mode: null }, snapshotSec: cfg.snapshotSec, error: 'Home Assistant ist nicht eingerichtet (Einstellungen → Dienste & Zugänge → Home Assistant)' };
    }
    if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.data;
    const states = await ha.getStates();
    const all = buildCameras(states, cfg);
    const { visible: cameras, hidden: hiddenCameras } = splitHidden(all, cfg.hiddenCams);
    const g = deps?.getGuardian?.() || {};
    const controls = dropHiddenControls(buildControls(states, all, cfg, g.modeEntityId || null), hiddenCameras);
    const data = {
        enabled: cfg.enabled, haConfigured: true, cameras, controls, snapshotSec: cfg.snapshotSec, updatedAt: Date.now(),
        hiddenCameras: hiddenCameras.map(c => ({ entityId: c.entityId, name: c.name, available: c.available })),
    };
    cache = { at: Date.now(), data };
    return data;
}

/** Alle Kamera-Entities (auch ausgeblendete) für die Auswahl im Admin. */
export async function discoverAll() {
    const states = await ha.getStates();
    return states.filter(s => s.entity_id.startsWith('camera.')).map(s => ({ entityId: s.entity_id, name: nameOf(s), state: s.state }));
}

function findControl(board, entityId) {
    const c = board.controls;
    const siren = c.sirens.find(x => x.entityId === entityId);
    if (siren) return { ...siren, kind: 'siren' };
    const light = c.lights.find(x => x.entityId === entityId);
    if (light) return { ...light, kind: 'light' };
    const action = c.actions.find(x => x.entityId === entityId);
    if (action) return { ...action, kind: 'action' };
    if (c.mode?.entityId === entityId) return { ...c.mode, kind: 'mode' };
    for (const dirs of Object.values(c.ptz)) {
        if (Object.values(dirs).includes(entityId)) return { entityId, kind: 'ptz' };
    }
    return null;
}

/**
 * Bedienelement schalten. Wirft Fehler mit .status (400/401/403/502).
 */
export async function runAction({ entityId, op, option, pin }, adminPin) {
    const fail = (status, msg) => Object.assign(new Error(msg), { status });
    if (typeof entityId !== 'string' || typeof op !== 'string') throw fail(400, 'entityId und op fehlen');
    const board = await getBoard(false);
    if (!board.enabled) throw fail(403, 'Kamera-Board ist deaktiviert');
    const control = findControl(board, entityId);
    if (!control) throw fail(403, 'Diese Entity ist kein Bedienelement des Kamera-Boards');
    const service = serviceFor(entityId, op);
    if (!service) throw fail(400, `Bedienung „${op}“ ist für ${entityId} nicht möglich`);
    if (needsPin(control, op) && pin !== adminPin) throw fail(401, 'Falsche PIN');
    const data = { entity_id: entityId };
    if (op === 'select') {
        if (!control.options?.includes(option)) throw fail(400, 'Unbekannte Option');
        data.option = option;
    }
    try {
        await ha.callService(service, data);
    } catch (e) {
        throw fail(502, e.message);
    }
    console.log(`[Kameras] ${service} ${entityId}${data.option ? ` → ${data.option}` : ''}`);
    cache = null;
    deps?.refreshGuardian?.();
    return { success: true, service };
}

export function initCameraBoard(d) {
    deps = d;
}

/**
 * Quellen für ein Bild in Reihenfolge: zuletzt funktionierende zuerst, dann
 * die angefragte Kamera und ihre Ersatzquellen aus dem Board.
 */
const lastGood = new Map(); // entityId → { src, at }
const GOOD_MS = 5 * 60 * 1000;

export function sourcesFor(entityId, cameras = cache?.data?.cameras || [], { hd = false } = {}) {
    const cam = cameras.find(c => c.entityId === entityId || c.hdEntityId === entityId);
    let list = [entityId];
    if (cam) {
        const first = hd && cam.hdEntityId ? cam.hdEntityId : entityId;
        list = [first, cam.entityId, ...(cam.fallbacks || [])];
    }
    const good = lastGood.get(`${entityId}|${hd}`);
    if (good && Date.now() - good.at < GOOD_MS) list.unshift(good.src);
    return [...new Set(list)];
}

/** Erste Quelle, die liefert. `open(src)` wirft bei Fehler. */
export async function withFallback(entityId, open, { hd = false } = {}) {
    if (!cache) { try { await getBoard(false); } catch { /* ohne Board nur die Kamera selbst */ } }
    const errors = [];
    for (const src of sourcesFor(entityId, undefined, { hd })) {
        try {
            const out = await open(src);
            lastGood.set(`${entityId}|${hd}`, { src, at: Date.now() });
            return out;
        } catch (e) {
            if (e.name === 'AbortError' && e.clientGone) throw e;
            errors.push(`${src}: ${e.message}`);
        }
    }
    lastGood.delete(`${entityId}|${hd}`);
    throw new Error(errors.join(' · '));
}

export const CAMERA_ID = /^camera\.[a-z0-9_]+$/;
