// Run with: node server/test/taschengeld.test.js
import assert from 'node:assert/strict';
import { fetchUebersicht, normalizeUrl } from '../taschengeld.js';

const UEB = {
    kindId: 2, name: 'A', bild: '🦊', gesamt: 11200, offenerEingang: 500,
    spass: { kontoId: 4, stand: 1800, verfuegbar: 1450 },
    sparziele: [{ kontoId: 17, name: 'Fahrrad', stand: 8000, ziel: 25000, zinssatzProzent: 5, bild: '🚲' }],
    gebunden: 8000, offeneAntraege: 1, naechsteZinsen: '2026-12-27',
};

function fakeFetch(routes, calls) {
    return async (url, opts) => {
        calls.push({ url, auth: opts?.headers?.Authorization });
        const r = routes[url];
        if (!r) return new Response('{}', { status: 404 });
        return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    };
}

// URL ohne Schrägstrich am Ende
assert.equal(normalizeUrl('https://x/'), 'https://x');
assert.equal(normalizeUrl(' https://x// '), 'https://x');

// Normalfall
{
    const calls = [];
    const f = fakeFetch({
        'https://x/api/v1/kinder': { body: [{ id: 2, name: 'A', bild: '🦊' }] },
        'https://x/api/v1/kinder/2/uebersicht': { body: UEB },
    }, calls);
    const kinder = await fetchUebersicht({ url: 'https://x/', key: 'k' }, f);
    assert.deepEqual(calls.map(c => c.url), ['https://x/api/v1/kinder', 'https://x/api/v1/kinder/2/uebersicht']);
    assert.ok(calls.every(c => c.auth === 'Bearer k'));
    assert.deepEqual(kinder, [{
        id: 2, name: 'A', bild: '🦊', verfuegbar: 1450, spass: 1800, offenerEingang: 500,
        gebunden: 8000, gesamt: 11200, offeneAntraege: 1,
        sparziele: [{ name: 'Fahrrad', bild: '🚲', stand: 8000, ziel: 25000 }],
    }]);
}

// ziel: null bleibt null
{
    const f = fakeFetch({
        'https://x/api/v1/kinder': { body: [{ id: 2 }] },
        'https://x/api/v1/kinder/2/uebersicht': { body: { ...UEB, sparziele: [{ ...UEB.sparziele[0], ziel: null }] } },
    }, []);
    const [k] = await fetchUebersicht({ url: 'https://x', key: 'k' }, f);
    assert.equal(k.sparziele[0].ziel, null);
}

// 401 → verständlicher Fehler
{
    const f = fakeFetch({ 'https://x/api/v1/kinder': { status: 401, body: { fehler: 'schluessel_ungueltig' } } }, []);
    await assert.rejects(fetchUebersicht({ url: 'https://x', key: 'k' }, f), /Schlüssel/);
}

// Ein Kind schlägt fehl → keine halbe Liste
{
    const f = fakeFetch({
        'https://x/api/v1/kinder': { body: [{ id: 2 }, { id: 3 }] },
        'https://x/api/v1/kinder/2/uebersicht': { body: UEB },
        'https://x/api/v1/kinder/3/uebersicht': { status: 500, body: {} },
    }, []);
    await assert.rejects(fetchUebersicht({ url: 'https://x', key: 'k' }, f));
}

// Nicht eingerichtet
await assert.rejects(fetchUebersicht({ url: '', key: '' }, async () => { throw new Error('nie'); }), /eingerichtet/);

console.log('taschengeld.test.js: ok');
