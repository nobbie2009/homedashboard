import assert from 'node:assert/strict';
import { baseName, buildCameras, buildControls, serviceFor, needsPin } from '../cameras.js';

const st = (entity_id, friendly_name, state = 'idle', attributes = {}) => ({ entity_id, state, attributes: { friendly_name, ...attributes } });

const states = [
    st('camera.front_door_hochauflosung', 'Front Door Hochauflösung'),
    st('camera.front_door_standardauflosung', 'Front Door Standardauflösung'),
    st('camera.vorgarten', 'Vorgarten', 'recording'),
    st('camera.vorgarten_standardauflosung', 'Vorgarten Standardauflösung'),
    st('camera.vorgarten_schnappschusse', 'Vorgarten Schnappschüsse in Hochauflösung'),
    st('camera.dwd_precipitation', 'DWD weather maps Precipitation', 'Radar'),
    st('camera.aussen_standardauflosung', 'Aussen Standardauflösung'),
    st('camera.lsc', 'LSC Smart PTZ Camera', 'unavailable'),
    st('siren.aussen_sirene', 'Aussen Sirene', 'unknown'),
    st('siren.front_door_sirene', 'Front Door Sirene', 'unknown'),
    st('button.aussen_ptz_links', 'Aussen PTZ links', 'unknown'),
    st('button.aussen_ptz_rechts', 'Aussen PTZ rechts', 'unknown'),
    st('button.aussen_ptz_stopp', 'Aussen PTZ-Stopp', 'unknown'),
    st('button.aussen_gehe_zu_startposition', 'Aussen Gehe zu Startposition', 'unknown'),
    st('button.aussen_setze_startposition', 'Aussen Setze aktuelle Position als Startposition', 'unknown'),
    st('button.aussen_ptz_calibrate', 'Aussen PTZ calibrate', 'unavailable'),
    st('light.vorgarten_flutlicht', 'Vorgarten Flutlicht', 'off'),
    st('light.kueche', 'Küche', 'on'),
    st('script.guardian_alarmfall_auslosen', 'ALARMFALL auslösen', 'off'),
    st('script.guardian_alarmfall_beenden', 'ALARMFALL beenden', 'off'),
    st('input_select.guardian_modus', 'Guardian Modus', 'Nacht', { options: ['Tag', 'Nacht', 'Urlaub'] }),
];

assert.equal(baseName('Front Door Hochauflösung'), 'Front Door');
assert.equal(baseName('Aussen Standardauflösung'), 'Aussen');
assert.equal(baseName('Vorgarten'), 'Vorgarten');

const cams = buildCameras(states);
const ids = cams.map(c => c.entityId);
assert.ok(!ids.includes('camera.dwd_precipitation'), 'Wetterradar ausgeschlossen');
assert.ok(!ids.includes('camera.vorgarten_schnappschusse'), 'Schnappschuss-Kamera ausgeschlossen');
const fd = cams.find(c => c.name === 'Front Door');
assert.equal(fd.entityId, 'camera.front_door_standardauflosung');
assert.equal(fd.hdEntityId, 'camera.front_door_hochauflosung');
assert.equal(cams.find(c => c.name === 'Vorgarten').entityId, 'camera.vorgarten', 'Kamera ohne Zusatz bevorzugt');
assert.equal(cams[cams.length - 1].available, false, 'nicht verfügbare zuletzt');
assert.equal(cams.length, 4);

// explizite Auswahl + Namen
const explicit = buildCameras(states, { cameras: ['camera.aussen_standardauflosung', 'camera.vorgarten'], names: { 'camera.vorgarten': 'Einfahrt' } });
assert.deepEqual(explicit.map(c => c.name), ['Aussen', 'Einfahrt']);
assert.equal(buildCameras(states, { hidden: ['camera.vorgarten'] }).find(c => c.entityId === 'camera.vorgarten'), undefined);

const ctl = buildControls(states, cams, {}, 'input_select.guardian_modus');
assert.deepEqual(ctl.sirens.map(s => s.entityId), ['siren.aussen_sirene', 'siren.front_door_sirene']);
assert.equal(ctl.sirens[0].camera, 'camera.aussen_standardauflosung');
assert.deepEqual(ctl.lights.map(l => l.entityId), ['light.vorgarten_flutlicht']);
assert.equal(ctl.lights[0].camera, 'camera.vorgarten');
assert.deepEqual(ctl.ptz['camera.aussen_standardauflosung'], {
    left: 'button.aussen_ptz_links', right: 'button.aussen_ptz_rechts', stop: 'button.aussen_ptz_stopp', home: 'button.aussen_gehe_zu_startposition',
});
const alarm = ctl.actions.find(a => a.entityId === 'script.guardian_alarmfall_auslosen');
const end = ctl.actions.find(a => a.entityId === 'script.guardian_alarmfall_beenden');
assert.equal(alarm.critical, true);
assert.equal(end.critical, false);
assert.deepEqual(ctl.mode.options, ['Tag', 'Nacht', 'Urlaub']);

// Dienste
assert.equal(serviceFor('siren.x', 'on'), 'siren.turn_on');
assert.equal(serviceFor('light.x', 'toggle'), 'light.toggle');
assert.equal(serviceFor('script.x', 'press'), 'script.turn_on');
assert.equal(serviceFor('input_select.x', 'select'), 'input_select.select_option');
assert.equal(serviceFor('lock.haustuer', 'off'), null, 'Schlösser nie');
assert.equal(serviceFor('light.x', 'press'), null);

// PIN
assert.equal(needsPin({ kind: 'siren' }, 'on'), true);
assert.equal(needsPin({ kind: 'siren' }, 'off'), false);
assert.equal(needsPin({ kind: 'light' }, 'on'), false);
assert.equal(needsPin({ kind: 'action', critical: true }, 'press'), true);
assert.equal(needsPin({ kind: 'mode' }, 'select'), true);
assert.equal(needsPin(null, 'on'), true);

console.log('cameras.test.js: alle Tests bestanden');
