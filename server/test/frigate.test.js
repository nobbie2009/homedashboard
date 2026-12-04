import assert from 'node:assert/strict';
import { normalizeEvents, haEntityFor, EVENT_ID } from '../frigate.js';

assert.equal(haEntityFor('Zaun-hinten'), 'camera.zaun_hinten');
assert.equal(haEntityFor('vorgarten', { vorgarten: 'camera.vorgarten_frigate' }), 'camera.vorgarten_frigate');
assert.ok(EVENT_ID.test('1733300000.123456-abc12d'));
assert.ok(!EVENT_ID.test('../../etc/passwd'));

const ev = normalizeEvents([
    { id: '1700000000.1-a', camera: 'vorgarten', label: 'person', start_time: 1700000000.1, end_time: 1700000010, data: { top_score: 0.874 }, has_snapshot: true, has_clip: true, zones: ['einfahrt'] },
    { id: '1700000100.5-b', camera: 'zaun_hinten', label: 'car', start_time: 1700000100.5, end_time: null, top_score: 0.71, sub_label: ['DE-AB123', 0.9] },
    { id: '../evil', camera: 'x', label: 'person', start_time: 1 },
]);
assert.equal(ev.length, 2);
assert.equal(ev[0].id, '1700000100.5-b', 'neueste zuerst');
assert.equal(ev[0].active, true);
assert.equal(ev[0].score, 71);
assert.equal(ev[0].subLabel, 'DE-AB123');
assert.equal(ev[1].score, 87);
assert.equal(ev[1].start, 1700000000100);
assert.equal(ev[1].entityId, 'camera.vorgarten');
assert.deepEqual(ev[1].zones, ['einfahrt']);
assert.equal(ev[1].hasClip, true);

console.log('frigate.test.js: alle Tests bestanden');
