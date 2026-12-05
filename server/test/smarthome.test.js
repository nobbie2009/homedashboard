import assert from 'node:assert/strict';
import { summarize, serviceFor, configuredIds, listSelectable } from '../smarthome.js';

const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes });

const light = summarize(st('light.kueche', 'on', { friendly_name: 'Küche', brightness: 128 }));
assert.equal(light.name, 'Küche');
assert.equal(light.control, 'toggle');
assert.equal(light.brightness, 50);
assert.equal(light.unavailable, false);

const clim = summarize(st('climate.bad', 'heat', { current_temperature: 20.5, temperature: 22, target_temp_step: 0.5 }));
assert.equal(clim.control, 'climate');
assert.equal(clim.target, 22);
assert.equal(clim.current, 20.5);

assert.equal(summarize(st('switch.x', 'unavailable')).unavailable, true);
assert.equal(summarize(st('script.y', 'unknown')).unavailable, false);
assert.equal(summarize(st('sensor.temp', '21.3', { unit_of_measurement: '°C' })).unit, '°C');

assert.deepEqual(serviceFor('light.kueche', 'toggle'), { service: 'light.toggle', data: { entity_id: 'light.kueche' } });
assert.deepEqual(serviceFor('scene.abend', 'run'), { service: 'scene.turn_on', data: { entity_id: 'scene.abend' } });
assert.equal(serviceFor('cover.wohnzimmer', 'close').service, 'cover.close_cover');
assert.equal(serviceFor('light.kueche', 'brightness', 150).data.brightness_pct, 100);
assert.equal(serviceFor('climate.bad', 'temperature', 21.5).data.temperature, 21.5);
assert.throws(() => serviceFor('sensor.temp', 'toggle'));
assert.throws(() => serviceFor('lock.haustuer', 'toggle'));
assert.throws(() => serviceFor('light.kueche', 'run'));
assert.throws(() => serviceFor('climate.bad', 'temperature', 80));

const ids = configuredIds({ smarthome: { tiles: [{ entity_id: 'light.a' }, { entity_id: '' }] } });
assert.ok(ids.has('light.a'));
assert.equal(ids.size, 1);

const sel = listSelectable([st('lock.x', 'locked'), st('switch.b', 'on', { friendly_name: 'B' }), st('light.a', 'off', { friendly_name: 'A' })]);
assert.deepEqual(sel.map(s => s.entity_id), ['light.a', 'switch.b']);

console.log('smarthome.test.js: ok');
