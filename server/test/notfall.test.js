import assert from 'node:assert/strict';
import { parseList, itemKey, DEFAULT_LISTS, DEFAULT_SHELTERS, DEFAULT_CONTACTS } from '../notfall.js';

const s = parseList(`Ohne Abschnitt
## Sofort
- Fenster schließen
- Radio an | MDR Thüringen

## Danach
* Lüften
`);
assert.deepEqual(s.map(x => x.title), ['Allgemein', 'Sofort', 'Danach']);
assert.equal(s[1].items[1].text, 'Radio an');
assert.equal(s[1].items[1].note, 'MDR Thüringen');
assert.equal(s[1].items[0].note, null);
assert.equal(s[2].items[0].text, 'Lüften');
assert.equal(itemKey('Fenster schließen'), itemKey('  fenster schließen '), 'Schlüssel unabhängig von Groß/Klein und Rand');
assert.notEqual(itemKey('a'), itemKey('b'));

// Voreinstellungen: alle Listen parsen, keine doppelten Schlüssel je Liste
for (const l of DEFAULT_LISTS) {
    const secs = parseList(l.text);
    assert.ok(secs.length >= 3, `${l.id} hat Abschnitte`);
    const ids = secs.flatMap(x => x.items.map(i => i.id));
    assert.equal(new Set(ids).size, ids.length, `${l.id}: eindeutige Punkte`);
}
// Sachlich wichtige Punkte nicht versehentlich verlieren
const abc = DEFAULT_LISTS.find(l => l.id === 'abc').text;
assert.match(abc, /Jodtabletten NUR nach behördlicher Aufforderung/);
assert.match(abc, /Chemie.*NICHT in den Keller/);
assert.match(DEFAULT_LISTS.find(l => l.id === 'krieg').text, /Entwarnung: 1 Minute Dauerton/);
assert.ok(DEFAULT_CONTACTS.some(c => c.phone === '112'));
assert.ok(DEFAULT_SHELTERS.length >= 3);

console.log('notfall.test.js: alle Tests bestanden');

// --- Automatischer Druck der Notfallmappe ---
{
    const { lageTrigger, autoPrintDecision, initNotfall, onLage, autoPrintStatus } = await import('../notfall.js');
    const snap = (level, floors = []) => ({ level, floors });
    assert.equal(lageTrigger(null), null);
    assert.deepEqual(lageTrigger(snap(3)), { level: 3, spannung: false, abc: false });
    assert.equal(lageTrigger(snap(2, [{ source: 'Bundestag', reason: 'Bundestag stellt den Spannungsfall fest' }])).spannung, true);
    assert.equal(lageTrigger(snap(2, [{ source: 'BfS Strahlung', reason: '3 Sonden ≥ 0.3 µSv/h' }])).abc, true);

    const T = (level, spannung = false, abc = false) => ({ level, spannung, abc });
    assert.equal(autoPrintDecision(T(3), null).print, false);
    assert.equal(autoPrintDecision(T(2), null).print, true, 'LAGE 2 druckt');
    assert.equal(autoPrintDecision(T(1), null).print, true, 'LAGE 1 druckt');
    assert.equal(autoPrintDecision(T(3, true), null).print, true, 'Spannungsfall druckt auch bei Stufe 3');
    assert.equal(autoPrintDecision(T(2), T(2)).print, false, 'nicht doppelt');
    assert.equal(autoPrintDecision(T(1), T(2)).print, true, 'Verschärfung 2 → 1 druckt erneut');
    assert.equal(autoPrintDecision(T(2), T(1)).print, false, 'Entspannung 1 → 2 druckt nicht');
    assert.equal(autoPrintDecision(T(2, true), T(2)).print, true, 'Spannungsfall kommt hinzu');
    assert.equal(autoPrintDecision(T(2, false, true), T(2)).print, true, 'ABC kommt hinzu');
    assert.equal(autoPrintDecision(T(4), T(2)).rearm, true, 'nach Entspannung wieder scharf');

    // Ablauf mit Drucker, der beim zweiten Zettel ausfällt und dann wieder geht
    const printed = [];
    let failOnce = true;
    const fs = await import('fs');
    const statePath = new URL('../data/notfall_state.json', import.meta.url);
    const backup = fs.existsSync(statePath) ? fs.readFileSync(statePath) : null;
    try {
        initNotfall({
            getConfig: () => ({}),
            broadcast: () => {},
            printSlip: async (z) => {
                if (printed.length === 2 && failOnce) { failOnce = false; throw new Error('Drucker aus'); }
                printed.push(z.title);
            },
            vorratSlip: () => ({ title: 'Notvorrat – fehlt noch', zeilen: [] }),
        });
        await onLage(snap(3));
        assert.equal(printed.length, 0);
        await onLage(snap(2));
        assert.equal(printed.length, 2, 'erste Zettel gedruckt, dann Fehler');
        assert.equal(autoPrintStatus().last.pending, true);
        await onLage(snap(2));
        assert.deepEqual(printed, ['NINA-Warnungen', 'Spannungs-/Kriegsfall', 'Ausweichen / Evakuierung', 'ABC-Lage', 'Notvorrat – fehlt noch'], 'Rest nachgedruckt, nichts doppelt');
        await onLage(snap(2));
        assert.equal(printed.length, 5, 'kein zweiter Druck');
        await onLage(snap(1));
        assert.equal(printed.length, 10, 'Verschärfung druckt erneut');
        await onLage(snap(4));
        assert.equal(autoPrintStatus().last, null, 'wieder scharf');
    } finally {
        if (backup) fs.writeFileSync(statePath, backup); else fs.rmSync(statePath, { force: true });
    }
}
console.log('notfall.test.js: Autodruck bestanden');

// --- NINA-Warnungen drucken ---
{
    const { ninaWarnings, ninaLines, initNotfall, onLage } = await import('../notfall.js');
    const { parseNinaDetail, ninaText } = await import('../lageSources.js');
    assert.deepEqual(ninaText('Bitte <b>Fenster</b> schließen.<br/>Radio&nbsp;hören<ul><li>A</li><li>B</li></ul>'), ['Bitte Fenster schließen.', 'Radio hören', '- A', '- B']);
    const cap = {
        identifier: 'mow.DE-TH-NDH-W001', msgType: 'Alert', status: 'Actual', sent: '2026-12-04T10:00:00+01:00',
        info: [{ language: 'de-DE', headline: 'Gefahrstoffaustritt in Nordhausen', severity: 'Severe', description: 'Bei einem Brand werden Schadstoffe freigesetzt.',
            instruction: 'Fenster und Türen geschlossen halten.<br>Lüftungen ausschalten.', senderName: 'Landkreis Nordhausen', area: [{ areaDesc: 'Stadt Nordhausen' }] }],
    };
    const d = parseNinaDetail(cap);
    assert.equal(d.headline, 'Gefahrstoffaustritt in Nordhausen');
    assert.deepEqual(d.instruction, ['Fenster und Türen geschlossen halten.', 'Lüftungen ausschalten.']);
    const lines = ninaLines({ id: 'x', scope: 'Region' }, d);
    assert.equal(lines[0], 'WARNUNG: Gefahrstoffaustritt in Nordhausen');
    assert.ok(lines.includes('HANDLUNGSEMPFEHLUNG'));
    assert.ok(lines.includes('> Lüftungen ausschalten.'));
    assert.ok(lines.some(l => l.includes('Stadt Nordhausen')));

    const lage = (local, level = 4) => ({ level, floors: [], official: { ninaLocal: local, ninaNational: [] } });
    assert.equal(ninaWarnings(lage([{ id: 'dwd.1', weather: true }, { id: 'mow.1' }])).length, 1, 'Wetter ausgenommen');

    const fs = await import('fs');
    const statePath = new URL('../data/notfall_state.json', import.meta.url);
    const backup = fs.existsSync(statePath) ? fs.readFileSync(statePath) : null;
    const printed = [];
    try {
        fs.rmSync(statePath, { force: true });
        initNotfall({
            getConfig: () => ({}), broadcast: () => {},
            printSlip: async (z) => { printed.push(z); },
            fetchNinaDetail: async (id) => (id === 'mow.test' ? { ...d, status: 'Test' } : d),
        });
        await onLage(lage([{ id: 'mow.1', headline: 'Gefahrstoffaustritt' }]));
        assert.equal(printed.length, 1, 'neue Warnung auch bei ruhiger Lage gedruckt');
        assert.equal(printed[0].title, 'NINA-Warnung');
        await onLage(lage([{ id: 'mow.1' }]));
        assert.equal(printed.length, 1, 'nicht doppelt');
        await onLage(lage([{ id: 'mow.1' }, { id: 'mow.test' }]));
        assert.equal(printed.length, 1, 'Testmeldungen werden nicht gedruckt');
    } finally {
        if (backup) fs.writeFileSync(statePath, backup); else fs.rmSync(statePath, { force: true });
    }
}
console.log('notfall.test.js: NINA-Druck bestanden');

// --- Testdruck einer NINA-Warnung ---
{
    const { initNotfall, printNinaTest } = await import('../notfall.js');
    const out = [];
    initNotfall({ getConfig: () => ({}), broadcast: () => {}, printSlip: async (z) => { out.push(z); } });
    await printNinaTest();
    assert.equal(out.length, 1);
    const z = out[0];
    assert.match(z.title, /TEST/);
    assert.equal(z.zeilen[0], '*** TEST – KEINE ECHTE WARNUNG ***');
    assert.equal(z.zeilen[z.zeilen.length - 1], '*** TEST – KEINE ECHTE WARNUNG ***');
    assert.ok(z.zeilen.includes('HANDLUNGSEMPFEHLUNG'));
    assert.ok(z.zeilen.some(l => l.startsWith('Gebiet: Stadt Nordhausen')));
    console.log('--- Vorschau Testwarnung ---\n' + [z.title, z.untertitel, ...z.zeilen].join('\n'));
}
