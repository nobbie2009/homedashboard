import assert from 'node:assert/strict';
import { aircraftList, orderSources, tryFeeds, MIL_SOURCES, _reset } from '../adsb.js';

assert.deepEqual(aircraftList({ ac: [1] }), [1]);
assert.deepEqual(aircraftList({ aircraft: [2] }), [2]);
assert.equal(aircraftList({ msg: 'x' }), null);

const S = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
assert.deepEqual(orderSources(S, { last: 'b', blockedMap: new Map() }).map(s => s.key), ['b', 'a', 'c']);
assert.deepEqual(orderSources(S, { last: null, blockedMap: new Map([['a', Date.now() + 1000]]) }).map(s => s.key), ['b', 'c', 'a']);
assert.ok(MIL_SOURCES.some(s => s.key === 'adsb.fi'), 'adsb.fi als Ersatz');

// Ablauf: adsb.lol 403, adsb.fi liefert; danach wird adsb.lol übersprungen
const calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
    calls.push({ url, key: opts.headers['x-api-key'] || null });
    if (url.includes('adsb.lol')) return new Response('nope', { status: 403 });
    return new Response(JSON.stringify({ ac: [{ hex: 'abc' }] }), { status: 200 });
};
try {
    _reset();
    const r = await tryFeeds(MIL_SOURCES, s => s.url, { apiKey: 'K' });
    assert.equal(r.source, 'adsb.fi');
    assert.equal(r.list.length, 1);
    assert.equal(calls[0].key, 'K', 'Schlüssel nur an adsb.lol');
    assert.equal(calls[1].key, null);
    calls.length = 0;
    await tryFeeds(MIL_SOURCES, s => s.url);
    assert.ok(calls[0].url.includes('adsb.fi'), 'zuletzt gute Quelle zuerst, gesperrte übersprungen');
    assert.equal(calls.length, 1);
    // alles kaputt → Fehler nennt alle Quellen
    _reset();
    globalThis.fetch = async () => new Response('x', { status: 403 });
    await assert.rejects(tryFeeds(MIL_SOURCES, s => s.url), /adsb\.lol: HTTP 403.*adsb\.fi: HTTP 403.*airplanes\.live: HTTP 403/);
} finally {
    globalThis.fetch = realFetch;
}
console.log('adsb.test.js: alle Tests bestanden');
