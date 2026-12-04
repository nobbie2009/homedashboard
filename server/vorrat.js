/**
 * Notvorrat mit Soll-Mengen für den Haushalt.
 *
 * Soll-Mengen nach der Checkliste des BBK (10 Tage, ca. 2 200 kcal pro Person
 * und Tag), hochgerechnet auf Personen, Katzen und Tage. Bestand und
 * Mindesthaltbarkeit (MHD) je Posten liegen in server/data/vorrat_state.json
 * und werden per SSE („vorrat“) an alle Geräte verteilt.
 *
 * Eigene Posten: config.json → notfall.vorratExtra, eine Zeile je Posten:
 *   Gruppe | Name | Menge | Einheit
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { itemKey } from './notfall.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, 'data', 'vorrat_state.json');

/**
 * per: person  = je Person und Tag
 *      cat     = je Katze und Tag
 *      house   = je Haushalt und Tag
 *      pfix    = je Person (unabhängig von den Tagen)
 *      fix     = fester Wert
 */
export const DEFAULT_ITEMS = [
    // Getränke: 2 l pro Person und Tag (1,5 l trinken, 0,5 l kochen)
    { group: 'Getränke', name: 'Trinkwasser / Mineralwasser', unit: 'l', per: 'person', q: 2, note: 'Auch Saft, Tee zählen mit. Pool nur als Brauchwasser (WC)' },
    // Getreide 3,5 kg / 10 Tage
    { group: 'Getreide & Kartoffeln', name: 'Knäckebrot / Zwieback / Dauerbrot', unit: 'kg', per: 'person', q: 0.12 },
    { group: 'Getreide & Kartoffeln', name: 'Nudeln', unit: 'kg', per: 'person', q: 0.1 },
    { group: 'Getreide & Kartoffeln', name: 'Reis', unit: 'kg', per: 'person', q: 0.06 },
    { group: 'Getreide & Kartoffeln', name: 'Kartoffelpüree / Haferflocken', unit: 'kg', per: 'person', q: 0.07 },
    // Gemüse und Hülsenfrüchte 4 kg
    { group: 'Gemüse & Hülsenfrüchte', name: 'Gemüse in Dosen / Gläsern', unit: 'kg', per: 'person', q: 0.26, note: 'Abtropfgewicht' },
    { group: 'Gemüse & Hülsenfrüchte', name: 'Bohnen, Linsen, Erbsen (Dose)', unit: 'kg', per: 'person', q: 0.14 },
    // Obst und Nüsse 2,5 kg
    { group: 'Obst & Nüsse', name: 'Obst in Dosen / Gläsern', unit: 'kg', per: 'person', q: 0.2 },
    { group: 'Obst & Nüsse', name: 'Nüsse / Trockenobst', unit: 'kg', per: 'person', q: 0.05 },
    // Milch 2,6 kg
    { group: 'Milch, Fisch, Fleisch', name: 'H-Milch', unit: 'l', per: 'person', q: 0.2 },
    { group: 'Milch, Fisch, Fleisch', name: 'Hartkäse / Milchpulver', unit: 'kg', per: 'person', q: 0.06 },
    // Fisch, Fleisch, Eier 1,5 kg
    { group: 'Milch, Fisch, Fleisch', name: 'Fleisch- / Wurstkonserven', unit: 'kg', per: 'person', q: 0.09 },
    { group: 'Milch, Fisch, Fleisch', name: 'Fischkonserven', unit: 'kg', per: 'person', q: 0.06 },
    // Fette 0,36 kg und Sonstiges
    { group: 'Fette & Sonstiges', name: 'Speiseöl', unit: 'l', per: 'person', q: 0.036 },
    { group: 'Fette & Sonstiges', name: 'Fertiggerichte / Eintopf-Dosen', unit: 'Portionen', per: 'person', q: 0.5, note: 'Schnell warm zu machen, auch kalt essbar' },
    { group: 'Fette & Sonstiges', name: 'Zucker / Honig / Marmelade', unit: 'kg', per: 'person', q: 0.05 },
    { group: 'Fette & Sonstiges', name: 'Salz', unit: 'kg', per: 'fix', q: 0.5 },
    { group: 'Fette & Sonstiges', name: 'Kaffee / Tee / Kakao', unit: 'Packungen', per: 'fix', q: 3 },
    // Katzen
    { group: 'Katzen', name: 'Nassfutter', unit: 'kg', per: 'cat', q: 0.2 },
    { group: 'Katzen', name: 'Trockenfutter', unit: 'kg', per: 'cat', q: 0.03 },
    { group: 'Katzen', name: 'Katzenstreu', unit: 'l', per: 'cat', q: 0.8 },
    { group: 'Katzen', name: 'Wasser für die Katzen', unit: 'l', per: 'cat', q: 0.2 },
    // Hygiene
    { group: 'Hygiene', name: 'Toilettenpapier', unit: 'Rollen', per: 'person', q: 0.3 },
    { group: 'Hygiene', name: 'Müllbeutel (stabil, auch als Notklo)', unit: 'Stück', per: 'house', q: 2 },
    { group: 'Hygiene', name: 'Feuchttücher', unit: 'Packungen', per: 'pfix', q: 1 },
    { group: 'Hygiene', name: 'Seife / Duschgel', unit: 'Stück', per: 'fix', q: 3 },
    { group: 'Hygiene', name: 'Zahnpasta', unit: 'Tuben', per: 'fix', q: 2 },
    { group: 'Hygiene', name: 'Hände-Desinfektionsmittel', unit: 'l', per: 'fix', q: 0.5 },
    { group: 'Hygiene', name: 'Einweghandschuhe', unit: 'Stück', per: 'fix', q: 50 },
    // Energie und Licht
    { group: 'Energie & Licht', name: 'Gaskartuschen (Campingkocher)', unit: 'Stück', per: 'house', q: 0.5, note: 'Ca. 2 h Brenndauer je 227-g-Kartusche' },
    { group: 'Energie & Licht', name: 'Taschenlampe / Stirnlampe', unit: 'Stück', per: 'pfix', q: 1 },
    { group: 'Energie & Licht', name: 'Batterien AA', unit: 'Stück', per: 'fix', q: 16 },
    { group: 'Energie & Licht', name: 'Batterien AAA', unit: 'Stück', per: 'fix', q: 8 },
    { group: 'Energie & Licht', name: 'Powerbank (geladen)', unit: 'Stück', per: 'fix', q: 2 },
    { group: 'Energie & Licht', name: 'Kerzen / Teelichter', unit: 'Stück', per: 'house', q: 3 },
    { group: 'Energie & Licht', name: 'Feuerzeug / Streichhölzer', unit: 'Stück', per: 'fix', q: 3 },
    { group: 'Energie & Licht', name: 'Kurbel- oder Batterieradio', unit: 'Stück', per: 'fix', q: 1 },
    // Hausapotheke
    { group: 'Hausapotheke', name: 'Persönliche Dauermedikamente', unit: 'Wochen', per: 'fix', q: 4, note: 'Je Person, die welche braucht' },
    { group: 'Hausapotheke', name: 'Schmerz-/Fiebermittel Erwachsene', unit: 'Packungen', per: 'fix', q: 2 },
    { group: 'Hausapotheke', name: 'Schmerz-/Fiebermittel Kinder (Saft/Zäpfchen)', unit: 'Packungen', per: 'fix', q: 2, note: 'Dosierung nach Gewicht' },
    { group: 'Hausapotheke', name: 'Elektrolytpulver (Durchfall)', unit: 'Beutel', per: 'pfix', q: 5 },
    { group: 'Hausapotheke', name: 'Verbandmaterial (DIN 13164) + Rettungsdecke', unit: 'Sets', per: 'fix', q: 1 },
    { group: 'Hausapotheke', name: 'Fieberthermometer', unit: 'Stück', per: 'fix', q: 1 },
    { group: 'Hausapotheke', name: 'Wund-/Hautdesinfektion', unit: 'Flaschen', per: 'fix', q: 1 },
    { group: 'Hausapotheke', name: 'FFP2-Masken', unit: 'Stück', per: 'pfix', q: 5 },
].map(i => ({ ...i, id: itemKey(`${i.group}|${i.name}`) }));

/** „Gruppe | Name | Menge | Einheit“ → Posten (feste Menge). */
export function parseExtra(text) {
    const out = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
        const parts = raw.split('|').map(s => s.trim());
        if (parts.length < 2 || !parts[1]) continue;
        const q = Number(String(parts[2] ?? '').replace(',', '.'));
        out.push({
            id: itemKey(`${parts[0]}|${parts[1]}`),
            group: parts[0] || 'Eigene Posten',
            name: parts[1],
            unit: parts[3] || 'Stück',
            per: 'fix',
            q: Number.isFinite(q) && q > 0 ? q : 1,
            custom: true,
        });
    }
    return out;
}

const ROUND_UP = new Set(['Stück', 'Rollen', 'Packungen', 'Portionen', 'Tuben', 'Beutel', 'Sets', 'Flaschen', 'Wochen']);

export function sollFor(item, { adults, kids, cats, days }) {
    const persons = adults + kids;
    let v;
    switch (item.per) {
        case 'person': v = item.q * persons * days; break;
        case 'cat': v = item.q * cats * days; break;
        case 'house': v = item.q * days; break;
        case 'pfix': v = item.q * persons; break;
        default: v = item.q;
    }
    if (item.per === 'cat' && cats === 0) return 0;
    if (ROUND_UP.has(item.unit)) return Math.ceil(v - 1e-9);
    return v >= 10 ? Math.ceil(v) : Math.ceil(v * 10 - 1e-9) / 10;
}

const DAY = 86400000;

/** Status eines Postens: ok | low | missing | expired | soon */
export function itemStatus(soll, have, mhd, now = Date.now()) {
    if (mhd) {
        const end = Date.parse(`${mhd}-01T00:00:00Z`);
        if (Number.isFinite(end)) {
            // MHD als Monat: gilt bis Monatsende
            const d = new Date(end); d.setUTCMonth(d.getUTCMonth() + 1);
            if (d.getTime() < now) return 'expired';
            if (d.getTime() - now < 60 * DAY) return 'soon';
        }
    }
    if (!soll) return 'ok';
    if (!have) return 'missing';
    return have >= soll ? 'ok' : 'low';
}

// ---------------------------------------------------------------------------
// Dienst
// ---------------------------------------------------------------------------

let deps = null; // { getConfig, broadcast }
let state = loadState();

function loadState() {
    try {
        const s = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
        return { settings: {}, stock: {}, ...s };
    } catch {
        return { settings: {}, stock: {} };
    }
}

function saveState() {
    try {
        fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
        fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
    } catch (e) {
        console.error('[Vorrat] Zustand nicht gespeichert:', e.message);
    }
}

const clampInt = (v, min, max, def) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

export function settings() {
    const cfg = deps?.getConfig() || {};
    const kidsDefault = Array.isArray(cfg.chores?.kids) && cfg.chores.kids.length ? cfg.chores.kids.length : 2;
    const s = state.settings || {};
    return {
        adults: clampInt(s.adults, 0, 20, 2),
        kids: clampInt(s.kids, 0, 20, kidsDefault),
        cats: clampInt(s.cats, 0, 20, 2),
        days: clampInt(s.days, 1, 90, 10),
    };
}

function items() {
    return [...DEFAULT_ITEMS, ...parseExtra(deps?.getConfig()?.notfall?.vorratExtra)];
}

export function getVorrat(now = Date.now()) {
    const set = settings();
    const groups = [];
    const cover = {}; // Gruppe → { soll, have } für „reicht für … Tage“
    for (const it of items()) {
        const soll = sollFor(it, set);
        const st = state.stock[it.id] || {};
        const have = typeof st.have === 'number' ? st.have : 0;
        const status = itemStatus(soll, have, st.mhd || null, now);
        let g = groups.find(x => x.title === it.group);
        if (!g) groups.push(g = { title: it.group, items: [] });
        g.items.push({ id: it.id, name: it.name, unit: it.unit, note: it.note || null, per: it.per, soll, have, mhd: st.mhd || null, at: st.at || null, by: st.by || null, status, custom: !!it.custom });
        if (['person', 'cat'].includes(it.per) && soll > 0) {
            const k = it.per === 'cat' ? 'Katzen' : it.group === 'Getränke' ? 'Wasser' : 'Essen';
            const c = (cover[k] ||= { soll: 0, have: 0 });
            // Anteil je Posten gleich gewichtet, Überbestand zählt nicht
            c.soll += 1;
            c.have += status === 'expired' ? 0 : Math.min(1, have / soll);
        }
    }
    const coverage = Object.fromEntries(Object.entries(cover).map(([k, c]) => [k, Math.floor((c.have / c.soll) * set.days * 10) / 10]));
    const all = groups.flatMap(g => g.items);
    return {
        settings: set,
        groups,
        coverage, // Tage
        counts: {
            ok: all.filter(i => i.status === 'ok').length,
            total: all.length,
            missing: all.filter(i => i.status === 'missing' || i.status === 'low').length,
            expired: all.filter(i => i.status === 'expired').length,
            soon: all.filter(i => i.status === 'soon').length,
        },
    };
}

const fail = (status, msg) => Object.assign(new Error(msg), { status });

export function setItem(id, { have, mhd } = {}, by = null) {
    if (!items().some(i => i.id === id)) throw fail(400, 'Unbekannter Posten');
    const cur = { ...(state.stock[id] || {}) };
    if (have !== undefined) {
        const n = Number(String(have).replace(',', '.'));
        if (!Number.isFinite(n) || n < 0 || n > 100000) throw fail(400, 'Ungültige Menge');
        cur.have = Math.round(n * 100) / 100;
    }
    if (mhd !== undefined) {
        if (mhd === null || mhd === '') delete cur.mhd;
        else if (/^\d{4}-\d{2}$/.test(String(mhd))) cur.mhd = String(mhd);
        else throw fail(400, 'MHD als JJJJ-MM angeben');
    }
    cur.at = Date.now();
    cur.by = by;
    state.stock[id] = cur;
    saveState();
    return publish();
}

export function setSettings(input = {}) {
    const next = { ...(state.settings || {}) };
    for (const k of ['adults', 'kids', 'cats', 'days']) {
        if (input[k] !== undefined) next[k] = clampInt(input[k], k === 'days' ? 1 : 0, k === 'days' ? 90 : 20, undefined);
    }
    state.settings = next;
    saveState();
    return publish();
}

function publish() {
    const data = getVorrat();
    deps?.broadcast('vorrat', data);
    return data;
}

const fmt = (n) => String(n).replace('.', ',');

/** Fehlende Mengen als Text („Nudeln: 1,5 kg“), inkl. abgelaufener Posten. */
export function missingLines(data = getVorrat()) {
    const out = [];
    for (const g of data.groups) {
        for (const i of g.items) {
            const need = i.status === 'expired' ? i.soll : Math.round((i.soll - i.have) * 100) / 100;
            if (need > 0 && ['missing', 'low', 'expired'].includes(i.status)) out.push({ group: g.title, text: `${i.name}: ${fmt(need)} ${i.unit}`, expired: i.status === 'expired' });
        }
    }
    return out;
}

/** Zettel für den Küchendrucker. */
export function slip({ onlyMissing = true } = {}) {
    const data = getVorrat();
    const s = data.settings;
    const zeilen = [`${s.adults} Erw. + ${s.kids} Kinder, ${s.cats} Katzen, ${s.days} Tage`];
    if (onlyMissing) {
        let last = null;
        for (const m of missingLines(data)) {
            if (m.group !== last) { zeilen.push('', m.group.toUpperCase()); last = m.group; }
            zeilen.push(`[ ] ${m.text}${m.expired ? ' (MHD abgelaufen)' : ''}`);
        }
        if (zeilen.length === 1) zeilen.push('', 'Alles vorhanden.');
    } else {
        for (const g of data.groups) {
            zeilen.push('', g.title.toUpperCase());
            for (const i of g.items) zeilen.push(`[${i.status === 'ok' || i.status === 'soon' ? 'x' : ' '}] ${i.name}: ${fmt(i.have)}/${fmt(i.soll)} ${i.unit}${i.mhd ? ` MHD ${i.mhd.split('-').reverse().join('/')}` : ''}`);
        }
    }
    return { title: onlyMissing ? 'Notvorrat – fehlt noch' : 'Notvorrat', untertitel: new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' }), zeilen };
}

export function initVorrat(d) {
    deps = d;
}
