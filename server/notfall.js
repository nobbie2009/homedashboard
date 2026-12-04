/**
 * Notfall-Checklisten (ABC-Lage, Spannungs-/Verteidigungsfall, Ausweichen),
 * Ausweichquartiere und Notfallkontakte.
 *
 * Inhalte: Voreinstellung hier im Code (angelehnt an die Empfehlungen von
 * BBK und BfS), änderbar im Admin (config.json → notfall). Abhak-Stand liegt
 * in server/data/notfall_state.json und wird per SSE an alle Geräte verteilt.
 *
 * Textformat einer Liste (Admin):
 *   ## Abschnitt
 *   - Punkt
 *   - Punkt | Hinweis in kleiner Schrift
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, 'data', 'notfall_state.json');

// ---------------------------------------------------------------------------
// Voreinstellungen
// ---------------------------------------------------------------------------

export const DEFAULT_LISTS = [
    {
        id: 'abc',
        title: 'ABC-Lage',
        subtitle: 'Freisetzung radioaktiver (A) oder chemischer (C) Stoffe, biologische Gefahr (B): Schutz im Haus suchen',
        text: `## Sofort (erste 15 Minuten)
- Alle ins Haus holen: Kinder, Katzen | Wer draußen war: Schuhe und Oberbekleidung vor der Tür ausziehen, in Müllbeutel
- Fenster und Türen schließen, Rollläden runter
- Lüftung, Klimagerät und Dunstabzug ausschalten | Kamin-/Ofenklappen schließen
- Warnung verfolgen: NINA, Cell Broadcast, MDR Thüringen (UKW), Kurbelradio | Anweisungen der Behörden gehen vor
- Strahlung (A): in den Keller bzw. innenliegenden Raum, weg von Außenwänden und Fenstern | Bleiben, bis die Behörden Entwarnung geben
- Chemie (C): obere Etage, innenliegender Raum – NICHT in den Keller | Viele Gase sind schwerer als Luft und sammeln sich unten
- Türritzen und Fensterfugen mit feuchten Tüchern/Klebeband abdichten
## Personen und Tiere
- Wer draußen war: duschen, Haare waschen (ohne Spülung), Kleidung im Beutel verschlossen lassen
- Hautkontakt mit Chemikalien: sofort ≥ 15 Minuten mit Wasser spülen, Augen ebenso | Giftnotruf Erfurt 0361 730 730
- Jodtabletten NUR nach behördlicher Aufforderung | Ausgabe über die Behörden; über 45 Jahre in der Regel nicht empfohlen; Kinder und Schwangere zuerst
- Katzen im Haus behalten, Katzenklo und Futter für mehrere Tage bereitstellen
- Medikamente der Familie zusammenlegen, Hausapotheke in den Schutzraum
## Wasser und Lebensmittel
- Leitungswasser jetzt in saubere Behälter füllen (Badewanne, Kanister), solange es unbelastet ist
- Pool als Brauchwasser für Toilettenspülung vormerken – nicht trinken
- Lebensmittel abgedeckt bzw. verpackt lagern, nichts aus dem Garten essen
## Kommunikation und Dienst
- Familie informieren: wo seid ihr, wer holt wen | Treffpunkt siehe „Ausweichen“
- DRK-Alarmierung/Dienst prüfen: wer betreut die Kinder, wenn ich in den Einsatz muss?
- Telefonleitungen freihalten, 112 nur im akuten Notfall
- Handys und Powerbanks laden, Tesla als Stromspeicher nutzbar halten
## Danach
- Erst nach Entwarnung lüften und ins Freie
- Gartenmöbel, Spielsachen, Auto außen abwaschen bevor Kinder sie anfassen | Nach Anweisung der Behörden
- Messwerte im Lage-Board (ODL-Karte) und Hinweise des BfS beachten`,
    },
    {
        id: 'krieg',
        title: 'Spannungs-/Kriegsfall',
        subtitle: 'Vorbereitung bei erhöhter Lage, Verhalten bei Luftalarm und nach einem Angriff',
        text: `## Vorbereiten, sobald LAGE 2 oder Spannungsfall
- Bargeld abheben (kleine Scheine, für ca. 2 Wochen)
- Kombi volltanken, Tesla auf 100 % laden | Kombi reicht auch ohne Strom – Reservekanister nur zugelassen und sicher lagern
- Notvorrat für 10 Tage prüfen: 2 l Wasser pro Person und Tag, haltbare Lebensmittel, Katzenfutter
- Medikamente für 4 Wochen besorgen, Rezepte jetzt einlösen
- Dokumentenmappe griffbereit: Ausweise, Pässe, Geburtsurkunden, Impfpässe, Versicherungen, Grundbuch, Kopie auf USB-Stick
- Notgepäck je Person: Rucksack mit Kleidung, Hygiene, Decke, Taschenlampe, Ladekabel, Kopie der Dokumente
- Katzen-Transportboxen und Impfnachweise bereitstellen
- Kurbelradio, Batterien, Gaskocher mit Kartuschen, Kerzen und Feuerzeug prüfen
- Keller als Schutzraum herrichten: Sitz-/Liegeplätze, Wasser, Licht, Radio, Erste-Hilfe-Tasche, Eimer mit Deckel als Notklo
- Fenster im Schutzraum von innen sichern (Splitterschutzfolie oder Platten)
- Familien-Treffpunkt und Abholregelung für Schule/Kita vereinbaren
- DRK: Erreichbarkeit und Einsatzbereitschaft klären, Familienbetreuung für Einsatzzeiten organisieren
## Luftalarm (Sirene: 1 Minute auf- und abschwellender Heulton)
- Sofort in den Keller/Schutzraum, Kinder und Katzen mitnehmen
- Notgepäck, Handy, Radio mitnehmen | Weg von Fenstern und Außentüren
- Feste Schuhe anziehen (Glassplitter)
- Gas am Haupthahn abdrehen, falls Zeit
- Bleiben bis zur Entwarnung | Entwarnung: 1 Minute Dauerton
## Nach einem Angriff
- Verletzte versorgen, 112 nur bei Lebensgefahr – Leitungen sind überlastet
- Haus auf Brand, Gasgeruch und Wasserschäden prüfen | Bei Gasgeruch: kein Licht, kein Handy im Haus, raus
- Nicht anfassen: Trümmer, Blindgänger, unbekannte Gegenstände
- Nachbarn nach Hilfebedarf fragen
- Lage über Radio/NINA verfolgen, Anweisungen der Behörden befolgen
## Zuhause sichern (bei längerer Abwesenheit)
- Guardian-Modus auf „Abwesend“ bzw. „Urlaub“ stellen
- Wasser-Haupthahn zu, Pool in den Wintermodus
- Wertsachen und Dokumente mitnehmen, Haus abschließen`,
    },
    {
        id: 'ausweichen',
        title: 'Ausweichen / Evakuierung',
        subtitle: 'Wenn die Behörden zur Evakuierung auffordern oder das Haus nicht mehr sicher ist',
        text: `## Entscheiden
- Nur nach Aufforderung der Behörden oder wenn das Haus unbewohnbar ist | Bei ABC-Lage zuerst Schutz im Haus suchen
- Ziel festlegen (siehe Unterkünfte) und Route über Landstraßen planen | Autobahnen und Militärrouten können gesperrt sein
- Familie und Gastgeber vorab informieren
## Mitnehmen
- Notgepäck aller Personen
- Dokumentenmappe, Bargeld, Karten
- Medikamente, Brille, Hörgeräte, Ladegeräte, Powerbanks
- Katzen in Transportboxen, Futter, Napf, Katzenklo
- Wasser und Proviant für die Fahrt, Decken
- Papier-Straßenkarte (Navi/Netz kann ausfallen)
## Haus verlassen
- Fenster und Türen schließen, Rollläden runter
- Strom: Kühlschrank bleibt an, sonst Sicherungen nach Bedarf
- Wasser und Gas abdrehen
- Guardian-Modus „Abwesend“, Zettel mit Ziel an die Familie (nicht an die Haustür)
- Mit dem Kombi fahren, wenn unsicher ist, ob am Ziel geladen werden kann`,
    },
];

export const DEFAULT_CONTACTS = [
    { name: 'Notruf Feuerwehr / Rettungsdienst', phone: '112' },
    { name: 'Polizei', phone: '110' },
    { name: 'Giftnotruf Erfurt (Thüringen)', phone: '0361 730 730' },
    { name: 'Ärztlicher Bereitschaftsdienst', phone: '116 117' },
];

export const DEFAULT_SHELTERS = [
    {
        id: 'zuhause', name: 'Zuhause – Keller', kind: 'Schutzraum',
        address: '', note: 'Erste Wahl bei Luftalarm und Strahlung. Bei Chemie-Lage obere Etage.', pets: true,
    },
    {
        id: 'familie', name: 'Familie / Freunde (bitte eintragen)', kind: 'Ausweichquartier',
        address: '', note: 'Im Admin Name, Adresse, Telefon und Plätze eintragen. Möglichst ein Ziel abseits von Großstädten und Militärstandorten.', pets: null,
    },
    {
        id: 'betreuung', name: 'Notunterkunft / Betreuungsstelle', kind: 'Behörde',
        address: '', note: 'Ort wird im Ereignisfall über Radio, NINA und die Gemeinde bekanntgegeben. Haustiere oft nicht erlaubt.', pets: false,
    },
    {
        id: 'drk', name: 'DRK Kreisverband Nordhausen', kind: 'Dienst / Betreuung',
        address: '', note: 'Als Mitarbeiter: Einsatzlage und Betreuungsplätze für Angehörige erfragen.', pets: null,
    },
];

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

/** Kurzer, stabiler Schlüssel aus Text (Abhak-Stand bleibt beim Umsortieren erhalten). */
export function itemKey(text) {
    let h = 5381;
    const s = String(text).trim().toLowerCase();
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
}

/** „## Abschnitt“ / „- Punkt | Hinweis“ → Abschnitte mit Punkten. */
export function parseList(text) {
    const sections = [];
    let cur = null;
    for (const raw of String(text || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        const h = line.match(/^#{1,3}\s*(.+)$/);
        if (h) {
            cur = { title: h[1].trim(), items: [] };
            sections.push(cur);
            continue;
        }
        const body = line.replace(/^[-*•]\s*/, '');
        if (!body) continue;
        if (!cur) {
            cur = { title: 'Allgemein', items: [] };
            sections.push(cur);
        }
        const [label, ...rest] = body.split('|');
        const note = rest.join('|').trim();
        cur.items.push({ id: itemKey(label), text: label.trim(), note: note || null });
    }
    return sections.filter(s => s.items.length);
}

// ---------------------------------------------------------------------------
// Dienst
// ---------------------------------------------------------------------------

let deps = null; // { getConfig, broadcast }
let state = loadState();

function loadState() {
    try {
        const s = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
        return { checked: {}, ...s };
    } catch {
        return { checked: {} };
    }
}

function saveState() {
    try {
        fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
        fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
    } catch (e) {
        console.error('[Notfall] Zustand nicht gespeichert:', e.message);
    }
}

export function notfallConfig() {
    const c = deps?.getConfig()?.notfall || {};
    const texts = c.lists && typeof c.lists === 'object' ? c.lists : {};
    return {
        lists: DEFAULT_LISTS.map(l => ({
            id: l.id,
            title: l.title,
            subtitle: l.subtitle,
            custom: typeof texts[l.id] === 'string' && texts[l.id].trim() !== '',
            text: typeof texts[l.id] === 'string' && texts[l.id].trim() ? texts[l.id] : l.text,
        })),
        shelters: Array.isArray(c.shelters) ? c.shelters : DEFAULT_SHELTERS,
        contacts: Array.isArray(c.contacts) ? c.contacts : DEFAULT_CONTACTS,
    };
}

export function getAll() {
    const cfg = notfallConfig();
    return {
        lists: cfg.lists.map(l => ({ id: l.id, title: l.title, subtitle: l.subtitle, custom: l.custom, sections: parseList(l.text) })),
        shelters: cfg.shelters,
        contacts: cfg.contacts,
        checked: state.checked,
    };
}

/** Voreinstellung einer Liste als Text (für „Zurücksetzen“ im Admin). */
export function defaultText(id) {
    return DEFAULT_LISTS.find(l => l.id === id)?.text ?? null;
}

export function setChecked(listId, itemId, checked, by) {
    const cfg = notfallConfig();
    const list = cfg.lists.find(l => l.id === listId);
    if (!list) throw Object.assign(new Error('Unbekannte Liste'), { status: 400 });
    const exists = parseList(list.text).some(s => s.items.some(i => i.id === itemId));
    if (!exists) throw Object.assign(new Error('Unbekannter Punkt'), { status: 400 });
    const m = (state.checked[listId] ||= {});
    if (checked) m[itemId] = { at: Date.now(), by: by || null };
    else delete m[itemId];
    saveState();
    deps?.broadcast('notfall', { checked: state.checked });
    return state.checked;
}

export function resetList(listId) {
    if (!notfallConfig().lists.some(l => l.id === listId)) throw Object.assign(new Error('Unbekannte Liste'), { status: 400 });
    delete state.checked[listId];
    saveState();
    deps?.broadcast('notfall', { checked: state.checked });
    return state.checked;
}

/** Zettel für den Küchendrucker: offene Punkte (oder alle). */
export function slipFor(listId, { onlyOpen = false } = {}) {
    const all = getAll();
    const list = all.lists.find(l => l.id === listId);
    if (!list) throw Object.assign(new Error('Unbekannte Liste'), { status: 400 });
    const done = all.checked[listId] || {};
    const zeilen = [];
    for (const s of list.sections) {
        const items = s.items.filter(i => !onlyOpen || !done[i.id]);
        if (!items.length) continue;
        zeilen.push('', s.title.toUpperCase());
        for (const i of items) zeilen.push(`[${done[i.id] ? 'x' : ' '}] ${i.text}`);
    }
    if (listId === 'ausweichen' || listId === 'krieg') {
        zeilen.push('', 'UNTERKÜNFTE');
        for (const sh of all.shelters) zeilen.push(`* ${sh.name}${sh.address ? ` – ${sh.address}` : ''}${sh.phone ? ` – ${sh.phone}` : ''}`);
    }
    zeilen.push('', 'NOTRUF');
    for (const c of all.contacts) zeilen.push(`${c.name}: ${c.phone}`);
    return { title: list.title, untertitel: new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' }), zeilen: zeilen.slice(1) };
}

// ---------------------------------------------------------------------------
// Automatischer Druck der Notfallmappe (für den Fall, dass später der Strom fehlt)
// ---------------------------------------------------------------------------

const SPANNUNG = /spannungsfall|verteidigungsfall|bündnisfall|buendnisfall|(?:artikel|art\.)\s*5\b/i;
const ABC = /strahlung|radioaktiv|radiolog|bfs|abc|cbrn|chemi|gefahrstoff|kernkraft|atom/i;

/** Was an der Lage druckrelevant ist. */
export function lageTrigger(snap) {
    if (!snap || !snap.level) return null;
    const floors = Array.isArray(snap.floors) ? snap.floors : [];
    const text = (f) => `${f.source || ''} ${f.reason || ''}`;
    return {
        level: snap.level,
        spannung: floors.some(f => SPANNUNG.test(text(f))),
        abc: floors.some(f => ABC.test(text(f))),
    };
}

/**
 * Soll jetzt gedruckt werden? Druckt bei LAGE ≤ 2 oder Spannungs-/Verteidigungsfall,
 * erneut bei weiterer Verschärfung (2 → 1, Spannungsfall oder ABC kommt hinzu).
 * Liefert { arm } zum Zurücksetzen, sobald sich die Lage entspannt hat.
 */
export function autoPrintDecision(t, last) {
    if (!t) return { print: false };
    const active = t.level <= 2 || t.spannung;
    if (!active) return { print: false, rearm: !!last };
    if (!last) return { print: true, reason: t.spannung && t.level > 2 ? 'Spannungsfall' : `LAGE ${t.level}` };
    if (t.level < last.level) return { print: true, reason: `LAGE ${last.level} → ${t.level}` };
    if (t.spannung && !last.spannung) return { print: true, reason: 'Spannungs-/Verteidigungsfall' };
    if (t.abc && !last.abc) return { print: true, reason: 'ABC-Lage' };
    return { print: false };
}

export function autoPrintConfig() {
    const c = deps?.getConfig()?.notfall?.autoPrint || {};
    return { enabled: c.enabled !== false, vorrat: c.vorrat !== false, nina: c.nina !== false };
}

// ---------------------------------------------------------------------------
// NINA-Warnungen
// ---------------------------------------------------------------------------

const fmtTime = (t) => (t ? new Date(t).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const MSG_TYPES = { Alert: 'Warnung', Update: 'Aktualisierung', Cancel: 'Entwarnung' };
const SEVERITY = { Extreme: 'extreme Gefahr', Severe: 'schwere Gefahr', Moderate: 'Gefahr', Minor: 'geringe Gefahr' };

/** Bevölkerungswarnungen aus der Lage: lokal (ohne Wetter) und bundesweite mit Lage-Wirkung. */
export function ninaWarnings(snap) {
    const o = snap?.official || {};
    const local = (o.ninaLocal || []).filter(w => w && w.id && !w.weather).map(w => ({ ...w, scope: 'Region' }));
    const national = (o.ninaNational || []).filter(w => w && w.id).map(w => ({ ...w, scope: 'bundesweit' }));
    const seen = new Set();
    return [...local, ...national].filter(w => !seen.has(w.id) && seen.add(w.id));
}

/** Zeilen einer Warnung; `d` = Volltext (fetchNinaDetail), sonst nur Überschrift. */
export function ninaLines(w, d = null) {
    const z = [];
    const type = MSG_TYPES[d?.msgType || w.msgType] || null;
    z.push(`${type ? `${type.toUpperCase()}: ` : ''}${d?.headline || w.headline || w.title || 'Warnung'}`);
    const meta = [SEVERITY[d?.severity || w.severity] || d?.severity || w.severity, w.scope, fmtTime(d?.sent || w.sent)].filter(Boolean);
    if (meta.length) z.push(meta.join(' · '));
    if (d?.areas?.length) z.push(`Gebiet: ${d.areas.slice(0, 6).join(', ')}${d.areas.length > 6 ? ' …' : ''}`);
    if (d?.description?.length) z.push('', ...d.description);
    if (d?.instruction?.length) z.push('', 'HANDLUNGSEMPFEHLUNG', ...d.instruction.map(l => (l.startsWith('- ') ? l : `> ${l}`)));
    if (d?.sender) z.push('', `Quelle: ${d.sender}`);
    if (d?.expires) z.push(`Gültig bis: ${fmtTime(d.expires)}`);
    if (!d) z.push('(Volltext nicht abrufbar – siehe NINA-App)');
    return z;
}

async function ninaDetail(w) {
    if (!deps?.fetchNinaDetail) return null;
    try { return await deps.fetchNinaDetail(w.id); } catch { return null; }
}

/**
 * Realistische Beispielwarnung im NINA/MoWaS-Format zum Testen des Drucks.
 * Deutlich als Test gekennzeichnet.
 */
export const NINA_TEST_DETAIL = {
    id: 'TEST', msgType: 'Alert', status: 'Exercise',
    headline: 'Gefahrstoffaustritt nach Großbrand in einem Gewerbebetrieb',
    severity: 'Severe',
    areas: ['Stadt Nordhausen', 'Gemeinde Werther', 'Gemeinde Hohenstein'],
    description: [
        'In einem Gewerbebetrieb im Stadtgebiet Nordhausen ist es zu einem Großbrand gekommen. Dabei werden Rauchgase und Schadstoffe freigesetzt.',
        'Die Rauchwolke zieht mit dem Wind in Richtung Nordost. Die Feuerwehr führt Messungen durch. Eine Gesundheitsgefährdung kann derzeit nicht ausgeschlossen werden.',
    ],
    instruction: [
        '- Suchen Sie umgehend ein Gebäude auf.',
        '- Halten Sie Fenster und Türen geschlossen.',
        '- Schalten Sie Lüftungs- und Klimaanlagen aus.',
        '- Nehmen Sie Kinder, Haustiere und Hilfsbedürftige ins Haus.',
        '- Meiden Sie das betroffene Gebiet und folgen Sie den Anweisungen der Einsatzkräfte.',
        '- Informieren Sie Ihre Nachbarn.',
        '- Achten Sie auf Durchsagen im Radio (MDR Thüringen) und Meldungen in der Warn-App NINA.',
        '- Wählen Sie den Notruf 112 nur in Notfällen.',
    ],
    sender: 'Landratsamt Nordhausen – Untere Katastrophenschutzbehörde',
};

/** Testdruck einer Warnung (Format wie eine echte NINA-Warnung). */
export async function printNinaTest() {
    if (!deps?.printSlip) throw new Error('Drucker nicht verfügbar');
    const now = Date.now();
    const zeilen = [
        '*** TEST – KEINE ECHTE WARNUNG ***',
        '',
        ...ninaLines({ id: 'TEST', scope: 'Region' }, { ...NINA_TEST_DETAIL, sent: new Date(now).toISOString(), expires: new Date(now + 6 * 3600000).toISOString() }),
        '',
        '*** TEST – KEINE ECHTE WARNUNG ***',
    ];
    await deps.printSlip({ title: 'NINA-Warnung (TEST)', untertitel: `Testdruck ${fmtTime(now)}`, zeilen });
    return { zeilen: zeilen.length };
}

/** Ein Zettel mit allen aktuellen Warnungen (für die Notfallmappe). */
export async function ninaSlip(snap) {
    const list = ninaWarnings(snap);
    const zeilen = [];
    for (const w of list) {
        if (zeilen.length) zeilen.push('', '-----');
        zeilen.push(...ninaLines(w, await ninaDetail(w)));
    }
    if (!zeilen.length) zeilen.push('Zurzeit keine Bevölkerungswarnung für die Region.', 'Warnungen verfolgen: NINA, Cell Broadcast, Radio, Sirenen.');
    return { title: 'NINA-Warnungen', untertitel: `Stand ${fmtTime(Date.now())}`, zeilen };
}

/** Neue Warnungen einzeln drucken (jede nur einmal). */
export async function printNewNina(snap) {
    const printed = (state.ninaPrinted ||= {});
    const now = Date.now();
    for (const [id, at] of Object.entries(printed)) if (now - at > 30 * 86400000) delete printed[id];
    const fresh = ninaWarnings(snap).filter(w => !printed[w.id]);
    const out = [];
    for (const w of fresh) {
        const d = await ninaDetail(w);
        if (d?.status && !/^actual$/i.test(d.status)) { printed[w.id] = now; continue; } // Test-/Übungsmeldungen
        await deps.printSlip({ title: 'NINA-Warnung', untertitel: `gedruckt ${fmtTime(now)}`, zeilen: ninaLines(w, d) });
        printed[w.id] = now;
        saveState();
        out.push(w.id);
    }
    return out;
}

/** Zettel der Notfallmappe in Druckreihenfolge (ohne NINA, das ist asynchron). */
export function mappeSlips(t = null, { vorrat = true } = {}) {
    const order = t?.abc ? ['abc', 'krieg', 'ausweichen'] : ['krieg', 'ausweichen', 'abc'];
    const slips = order.map(id => ({ id, zettel: slipFor(id) }));
    if (vorrat && deps?.vorratSlip) slips.push({ id: 'vorrat', zettel: deps.vorratSlip() });
    return slips;
}

let printing = false;

/** Alle Zettel drucken; bereits gedruckte (done) werden übersprungen. */
export async function printMappe(t = null, { done = [], reason = null, snap = null } = {}) {
    if (!deps?.printSlip) throw new Error('Drucker nicht verfügbar');
    const { vorrat, nina } = autoPrintConfig();
    const printed = [...done];
    const slips = mappeSlips(t, { vorrat });
    // Amtliche Warnungen zuerst
    if (nina && !printed.includes('nina')) {
        slips.unshift({ id: 'nina', zettel: await ninaSlip(snap) });
        // ab jetzt gelten die enthaltenen Warnungen als gedruckt
        const p = (state.ninaPrinted ||= {});
        for (const w of ninaWarnings(snap)) p[w.id] ||= Date.now();
    }
    for (const { id, zettel } of slips) {
        if (printed.includes(id)) continue;
        if (reason && id === (t?.abc ? 'abc' : 'krieg')) zettel.untertitel = `${reason} · ${zettel.untertitel}`;
        try {
            await deps.printSlip(zettel);
        } catch (e) {
            e.printed = printed;
            throw e;
        }
        printed.push(id);
    }
    return printed;
}

/** Bei jeder neuen Lage aufrufen (SSE-Event „lage“). */
export async function onLage(snap) {
    const cfg = autoPrintConfig();
    if (!cfg.enabled || printing) return;
    await mappeOnLage(snap);
    // Neue Bevölkerungswarnungen (NINA) immer einzeln drucken – unabhängig von der Stufe
    if (cfg.nina && !printing) {
        printing = true;
        try {
            const ids = await printNewNina(snap);
            if (ids.length) {
                console.log(`[Notfall] ${ids.length} NINA-Warnung(en) gedruckt`);
                deps?.broadcast('notfall-druck', { ok: true, reason: 'NINA-Warnung', at: Date.now() });
            }
        } catch (e) {
            console.error('[Notfall] NINA-Druck fehlgeschlagen:', e.message);
        } finally {
            printing = false;
        }
    }
}

async function mappeOnLage(snap) {
    const t = lageTrigger(snap);
    const last = state.autoPrint || null;
    // halb gedruckte Mappe (Drucker war aus) fertig drucken
    const pending = last && last.pending ? last : null;
    const d = autoPrintDecision(t, pending ? null : last);
    if (d.rearm && !pending) {
        delete state.autoPrint;
        saveState();
        console.log('[Notfall] Lage entspannt – automatischer Druck wieder scharf');
        return;
    }
    if (!d.print && !pending) return;
    if (pending && !(t && (t.level <= 2 || t.spannung))) {
        delete state.autoPrint;
        saveState();
        return;
    }
    printing = true;
    const reason = d.reason || pending?.reason || null;
    try {
        console.log(`[Notfall] Notfallmappe wird gedruckt (${reason})`);
        await printMappe(t, { done: pending?.done || [], reason, snap });
        state.autoPrint = { level: t.level, spannung: t.spannung, abc: t.abc, at: Date.now(), reason };
        saveState();
        deps?.broadcast('notfall-druck', { ok: true, reason, at: Date.now() });
    } catch (e) {
        console.error('[Notfall] Druck der Notfallmappe fehlgeschlagen:', e.message);
        // beim nächsten Lage-Zyklus erneut versuchen
        state.autoPrint = { level: t.level, spannung: t.spannung, abc: t.abc, at: Date.now(), reason, pending: true, done: e.printed || pending?.done || [], error: e.message };
        saveState();
        deps?.broadcast('notfall-druck', { ok: false, reason, error: e.message, at: Date.now() });
    } finally {
        printing = false;
    }
}

export function autoPrintStatus() {
    return { ...autoPrintConfig(), last: state.autoPrint || null, ninaPrinted: Object.keys(state.ninaPrinted || {}).length };
}

export function initNotfall(d) {
    deps = d;
}
