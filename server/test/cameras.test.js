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

const cams = buildCameras(states, { hiddenNames: [] });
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
const explicit = buildCameras(states, { hiddenNames: [], cameras: ['camera.aussen_standardauflosung', 'camera.vorgarten'], names: { 'camera.vorgarten': 'Einfahrt' } });
assert.deepEqual(explicit.map(c => c.name), ['Aussen', 'Einfahrt']);
assert.equal(buildCameras(states, { hidden: ['camera.vorgarten'] }).find(c => c.entityId === 'camera.vorgarten'), undefined);

const ctl = buildControls(states, cams, { hiddenNames: [] }, 'input_select.guardian_modus');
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

// Standard: „Aussen“ (andere Straße) ausgeblendet, samt Sirene und PTZ;
// Frigate-Klingel „Generic_ONVIF-001“ wird mit „Front Door“ zusammengelegt
{
    const real = [...states, st('camera.generic_onvif_001', 'Generic_ONVIF-001', 'recording')];
    const c = buildCameras(real);
    assert.ok(!c.some(x => x.name === 'Aussen'), 'Aussen ausgeblendet');
    const doors = c.filter(x => x.name === 'Front Door' || x.entityId === 'camera.generic_onvif_001');
    assert.equal(doors.length, 1, 'Klingel nur einmal');
    assert.equal(doors[0].entityId, 'camera.front_door_standardauflosung');
    assert.equal(doors[0].hdEntityId, 'camera.front_door_hochauflosung');
    assert.ok(doors[0].fallbacks.includes('camera.generic_onvif_001'));
    // Vorgarten: Frigate-Kachel mit Reolink als Ersatzquelle
    const vg = c.find(x => x.name === 'Vorgarten');
    assert.equal(vg.entityId, 'camera.vorgarten');
    assert.deepEqual(vg.fallbacks, ['camera.vorgarten_standardauflosung']);
    const k = buildControls(real, c, {}, null);
    assert.ok(!k.sirens.some(x => x.entityId === 'siren.aussen_sirene'));
    assert.equal(k.ptz['camera.aussen_standardauflosung'], undefined);
    // eigene Einstellungen überschreiben die Voreinstellung
    assert.ok(buildCameras(real, { hiddenNames: [] }).some(x => x.name === 'Aussen'));
    assert.equal(buildCameras(real, { merge: {} }).length, c.length + 1);
    // ist die Frigate-Kamera nicht erreichbar, nimmt die Kachel Reolink
    const down = real.map(x => (x.entity_id === 'camera.vorgarten' ? { ...x, state: 'unavailable' } : x));
    assert.equal(buildCameras(down).find(x => x.name === 'Vorgarten').entityId, 'camera.vorgarten_standardauflosung');
}

// Ersatzquellen-Reihenfolge
{
    const { sourcesFor } = await import('../cameras.js');
    const list = [{ entityId: 'camera.a', hdEntityId: 'camera.a_hd', fallbacks: ['camera.a_std', 'camera.a_hd'] }];
    assert.deepEqual(sourcesFor('camera.a', list), ['camera.a', 'camera.a_std', 'camera.a_hd']);
    assert.deepEqual(sourcesFor('camera.a_hd', list), ['camera.a_hd', 'camera.a', 'camera.a_std']);
    assert.deepEqual(sourcesFor('camera.x', list), ['camera.x']);
}

// --- Reihenfolge, Ausblenden, Guardian-Erklärungen ---
{
    const { splitHidden, dropHiddenControls, describeAction } = await import('../cameras.js');
    const st = [
        { entity_id: 'camera.a', state: 'idle', attributes: { friendly_name: 'Alpha' } },
        { entity_id: 'camera.b', state: 'idle', attributes: { friendly_name: 'Beta' } },
        { entity_id: 'camera.c_hd', state: 'idle', attributes: { friendly_name: 'Gamma Hochauflösung' } },
        { entity_id: 'camera.c', state: 'idle', attributes: { friendly_name: 'Gamma Standardauflösung' } },
        { entity_id: 'light.gamma_flutlicht', state: 'off', attributes: { friendly_name: 'Gamma Flutlicht' } },
        { entity_id: 'script.alarmfall', state: 'off', attributes: { friendly_name: 'Alarmfall' } },
        { entity_id: 'script.guardian_x', state: 'off', attributes: { friendly_name: 'Guardian X', description: 'Eigener Text' } },
    ];
    const ordered = buildCameras(st, { hiddenNames: [], order: ['camera.c_hd', 'camera.b'] });
    assert.deepEqual(ordered.map(c => c.name), ['Gamma', 'Beta', 'Alpha'], 'eigene Reihenfolge, Rest hinten');
    const { visible, hidden } = splitHidden(ordered, ['camera.c_hd']);
    assert.deepEqual(visible.map(c => c.name), ['Beta', 'Alpha'], 'HD-Variante blendet die ganze Kachel aus');
    assert.equal(hidden[0].name, 'Gamma');
    const k = dropHiddenControls(buildControls(st, ordered, { hiddenNames: [] }), hidden);
    assert.equal(k.lights.length, 0, 'Flutlicht der ausgeblendeten Kamera verschwindet');
    const acts = buildControls(st, ordered, { hiddenNames: [] }).actions;
    assert.match(acts.find(a => a.entityId === 'script.alarmfall').description, /ALARMFALL/);
    assert.equal(acts.find(a => a.entityId === 'script.guardian_x').description, 'Eigener Text');
    assert.match(describeAction('script.alarmfall_beenden', 'Alarmfall beenden'), /Beendet/);
    console.log('cameras order/hide ok');
}
