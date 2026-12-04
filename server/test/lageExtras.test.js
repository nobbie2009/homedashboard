import assert from 'node:assert/strict';
import { parseFrequency, frequencyState, fillGridUrl, parsePegel, parseQuakes, parseGdacs, parseCyber, cyberSummary } from '../lageExtras.js';

// Netzfrequenz
assert.equal(parseFrequency(49.987), 49.987);
assert.equal(parseFrequency({ frequency: '50,012' }), 50.012);
assert.equal(parseFrequency('<r><z>12:00:01</z><f>49.9912</f></r>'), 49.991);
assert.equal(parseFrequency('time 2026 12 04 value 50.03 Hz'), 50.03);
assert.equal(parseFrequency('nichts'), null);
// Energy-Charts-Zeitreihe: jüngster gültiger Wert, Zeitstempel ignorieren
assert.equal(parseFrequency({ unix_seconds: [1796000000, 1796000001, 1796000002], data: [49.97, 50.012, null] }), 50.012);
assert.equal(parseFrequency({ unix_seconds: [1], data: [null] }), null);
assert.equal(parseFrequency([{ f: 49.99 }, { f: 50.01 }]), 50.01);
const filled = fillGridUrl('https://x/frequency?start={start}&end={end}', Date.UTC(2026, 11, 4, 10, 0));
assert.equal(filled, 'https://x/frequency?start=2026-12-04T09%3A45Z&end=2026-12-04T10%3A01Z');
assert.equal(frequencyState(50.02), 'normal');
assert.equal(frequencyState(49.88), 'warn');
assert.equal(frequencyState(50.25), 'critical');
assert.equal(frequencyState(null), 'unknown');

// PEGELONLINE
const home = { lat: 51.5, lon: 10.79 };
const pegel = parsePegel([
    { uuid: 'a', longname: 'HALLE-TROTHA', latitude: 51.52, longitude: 11.95, water: { longname: 'SAALE' },
        timeseries: [{ shortname: 'W', unit: 'cm', currentMeasurement: { timestamp: '2026-12-04T10:00:00+01:00', value: 312, trend: 1, stateMnwMhw: 'high', stateNswHsw: 'normal' } }] },
    { uuid: 'b', longname: 'OHNE W', latitude: 51, longitude: 10, timeseries: [{ shortname: 'Q', currentMeasurement: { value: 5 } }] },
    { uuid: 'c', longname: 'NAH', latitude: 51.6, longitude: 10.8, water: { shortname: 'WERRA' },
        timeseries: [{ shortname: 'W', unit: 'cm', currentMeasurement: { value: '88', trend: -1, stateMnwMhw: 'normal', stateNswHsw: 'high' } }] },
], home);
assert.deepEqual(pegel.map(p => p.name), ['NAH', 'HALLE-TROTHA']);
assert.equal(pegel[1].state, 'high');
assert.equal(pegel[1].trend, 1);
assert.equal(pegel[0].value, 88);
assert.equal(pegel[0].hsw, true);
assert.equal(pegel[0].water, 'WERRA');

// USGS
const quakes = parseQuakes({ features: [
    { id: 'us1', properties: { mag: 4.6, place: 'Greece', time: 1, url: 'u', alert: null, tsunami: 0 }, geometry: { coordinates: [22, 38, 10] } },
    { id: 'us2', properties: { mag: 6.12, place: 'Japan', time: 2, alert: 'yellow', tsunami: 1 }, geometry: { coordinates: [140, 36, 30] } },
    { id: 'bad', properties: {}, geometry: { coordinates: [] } },
] }, home);
assert.deepEqual(quakes.map(q => q.id), ['us2', 'us1']);
assert.equal(quakes[0].mag, 6.1);
assert.equal(quakes[0].tsunami, true);
assert.equal(quakes[0].lat, 36);
assert.ok(quakes[1].distanceKm > 1000);

// GDACS
const g = parseGdacs({ features: [
    { properties: { eventtype: 'TC', eventid: 1, name: 'Sturm X', alertlevel: 'Orange', country: 'PH', fromdate: '2026-12-01T00:00:00', iscurrent: 'true', url: { report: 'r' }, severitydata: { severitytext: '150 km/h' } }, geometry: { type: 'Point', coordinates: [125, 12] } },
    { properties: { eventtype: 'TC', eventid: 1 }, geometry: { type: 'Polygon', coordinates: [] } },
    { properties: { eventtype: 'EQ', eventid: 2, name: 'Beben', alertlevel: 'Red', iscurrent: 'true' }, geometry: { type: 'Point', coordinates: [30, 40] } },
    { properties: { eventtype: 'FL', eventid: 3, alertlevel: 'Green', iscurrent: 'false' }, geometry: { type: 'Point', coordinates: [0, 0] } },
] });
assert.deepEqual(g.map(e => e.id), ['EQ-2', 'TC-1']);
assert.equal(g[1].typeLabel, 'Wirbelsturm');
assert.equal(g[1].level, 'orange');
assert.equal(g[1].severity, '150 km/h');

// CERT-Bund
const cyber = parseCyber([
    { title: '[UPDATE] [hoch] Mozilla Firefox: Mehrere Schwachstellen', date: Date.now() - 3600e3, url: 'x' },
    { title: '[NEU] [kritisch] Fortinet FortiOS: Schwachstelle ermöglicht Codeausführung', date: Date.now() - 7200e3 },
    { title: '[mittel] Linux Kernel: Schwachstelle', date: Date.now() - 3 * 86400e3 },
]);
assert.equal(cyber[0].severity, 'hoch');
assert.equal(cyber[0].title, 'Mozilla Firefox: Mehrere Schwachstellen');
assert.equal(cyber[1].isNew, true);
const sum = cyberSummary(cyber);
assert.equal(sum.last24h, 2);
assert.equal(sum.kritisch, 1);
assert.equal(sum.hoch, 1);
assert.equal(sum.top[0].severity, 'kritisch');

console.log('lageExtras.test.js: alle Tests bestanden');

// Ausweichen auf die nächste Quelle, wenn eine hängt oder Unsinn liefert
{
    const { fetchFrequency } = await import('../lageExtras.js');
    const realFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url) => {
        calls.push(String(url));
        if (String(url).includes('energy-charts')) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        if (String(url).includes('netzfrequenz.info')) return new Response('<html>Wartung</html>', { status: 200 });
        return new Response('<r><f>49.981</f></r>', { status: 200 });
    };
    try {
        const r = await fetchFrequency(null);
        assert.equal(r.hz, 49.981);
        assert.equal(r.source, 'netzfrequenzmessung.de');
        assert.equal(calls.length, 3);
        assert.ok(!calls[0].includes('{start}'), 'Platzhalter ersetzt');

        globalThis.fetch = async () => { throw new Error('ENOTFOUND'); };
        await assert.rejects(fetchFrequency('https://eigene/hz'), /eigene Quelle: ENOTFOUND .*Energy-Charts.*Zeitüberschreitung|eigene Quelle: ENOTFOUND/);
    } finally {
        globalThis.fetch = realFetch;
    }
}
console.log('lageExtras.test.js: Ausweichlogik ok');
