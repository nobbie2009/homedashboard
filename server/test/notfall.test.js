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
