import assert from 'node:assert/strict';
import { DEFAULT_ITEMS, sollFor, itemStatus, parseExtra, getVorrat, initVorrat, missingLines, slip } from '../vorrat.js';

const fam = { adults: 2, kids: 2, cats: 2, days: 10 };
const by = (name) => DEFAULT_ITEMS.find(i => i.name.startsWith(name));

// BBK: 2 l je Person und Tag → 4 Personen × 10 Tage = 80 l
assert.equal(sollFor(by('Trinkwasser'), fam), 80);
// Getreide gesamt 3,5 kg je Person / 10 Tage
const grain = DEFAULT_ITEMS.filter(i => i.group === 'Getreide & Kartoffeln').reduce((s, i) => s + i.q * 10, 0);
assert.ok(Math.abs(grain - 3.5) < 0.01, `Getreide ${grain}`);
assert.equal(sollFor(by('Nassfutter'), fam), 4);
assert.equal(sollFor(by('Nassfutter'), { ...fam, cats: 0 }), 0);
assert.equal(sollFor(by('Toilettenpapier'), fam), 12);
assert.equal(sollFor(by('Gaskartuschen'), fam), 5);
assert.equal(sollFor(by('FFP2'), fam), 20);
assert.equal(sollFor(by('Salz'), { ...fam, days: 30 }), 0.5, 'feste Menge');
assert.equal(new Set(DEFAULT_ITEMS.map(i => i.id)).size, DEFAULT_ITEMS.length, 'IDs eindeutig');

// Status
const now = Date.parse('2026-12-04T12:00:00Z');
assert.equal(itemStatus(10, 0, null, now), 'missing');
assert.equal(itemStatus(10, 5, null, now), 'low');
assert.equal(itemStatus(10, 10, null, now), 'ok');
assert.equal(itemStatus(10, 10, '2026-11', now), 'expired');
assert.equal(itemStatus(10, 10, '2026-12', now), 'soon', 'gilt bis Monatsende');
assert.equal(itemStatus(10, 10, '2027-06', now), 'ok');

// Eigene Posten
const ex = parseExtra('Baby | Windeln | 60 | Stück\nkaputt\nKatzen | Wurmkur | 2,5 | Tabletten');
assert.equal(ex.length, 2);
assert.equal(ex[1].q, 2.5);

// Dienst ohne Zustand: alles fehlt, Abdeckung 0 Tage
initVorrat({ getConfig: () => ({ chores: { kids: [{}, {}, {}] }, notfall: { vorratExtra: 'Baby | Windeln | 60 | Stück' } }), broadcast: () => {} });
const v = getVorrat();
assert.equal(v.settings.kids, 3, 'Kinder aus der Aufgaben-Konfiguration');
assert.ok(v.groups.some(g => g.title === 'Baby'));
assert.ok(v.coverage.Wasser <= v.settings.days);
assert.ok(missingLines(v).some(m => m.text === 'Trinkwasser / Mineralwasser: 100 l'));
assert.ok(slip().zeilen.length > 10);

console.log('vorrat.test.js: alle Tests bestanden');
