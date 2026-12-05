// SmartHome-Seite: eigene Kacheln für ausgewählte Home-Assistant-Geräte.
// Nur Entities, die in config.smarthome.tiles stehen, dürfen geschaltet werden.

export const DOMAINS = {
    light: { label: 'Licht', control: 'toggle' },
    switch: { label: 'Schalter', control: 'toggle' },
    fan: { label: 'Lüfter', control: 'toggle' },
    input_boolean: { label: 'Helfer', control: 'toggle' },
    cover: { label: 'Rollo', control: 'cover' },
    climate: { label: 'Heizung', control: 'climate' },
    script: { label: 'Skript', control: 'run' },
    scene: { label: 'Szene', control: 'run' },
    sensor: { label: 'Sensor', control: 'none' },
    binary_sensor: { label: 'Melder', control: 'none' },
};

export const domainOf = (entityId) => String(entityId || '').split('.')[0];

/** Kompakte Sicht auf einen HA-Zustand für die Kachel. */
export function summarize(s) {
    const domain = domainOf(s.entity_id);
    const a = s.attributes || {};
    const out = {
        entity_id: s.entity_id,
        domain,
        name: a.friendly_name || s.entity_id,
        state: s.state,
        unavailable: s.state === 'unavailable' || (s.state === 'unknown' && !['script', 'scene', 'sensor'].includes(domain)),
        control: DOMAINS[domain]?.control || 'none',
    };
    if (domain === 'light' && typeof a.brightness === 'number') out.brightness = Math.round(a.brightness / 2.55);
    if (domain === 'cover' && typeof a.current_position === 'number') out.position = a.current_position;
    if (domain === 'climate') {
        out.current = a.current_temperature ?? null;
        out.target = a.temperature ?? null;
        out.step = a.target_temp_step || 0.5;
        out.min = a.min_temp ?? 5;
        out.max = a.max_temp ?? 30;
    }
    if (domain === 'sensor' || domain === 'binary_sensor') {
        out.unit = a.unit_of_measurement || '';
        out.deviceClass = a.device_class || '';
    }
    return out;
}

/**
 * Welcher HA-Dienst gehört zu Aktion + Entity? Wirft bei unerlaubten Kombinationen.
 * action: toggle | run | open | close | stop | brightness | temperature
 */
export function serviceFor(entityId, action, value) {
    const domain = domainOf(entityId);
    const control = DOMAINS[domain]?.control;
    const data = { entity_id: entityId };
    if (control === 'toggle' && action === 'toggle') return { service: `${domain}.toggle`, data };
    if (control === 'run' && action === 'run') return { service: `${domain}.turn_on`, data };
    if (control === 'cover' && ['open', 'close', 'stop'].includes(action)) {
        return { service: `cover.${action}_cover`, data };
    }
    if (domain === 'light' && action === 'brightness') {
        const pct = Math.max(1, Math.min(100, Math.round(Number(value))));
        if (!Number.isFinite(pct)) throw new Error('Ungültige Helligkeit');
        return { service: 'light.turn_on', data: { ...data, brightness_pct: pct } };
    }
    if (control === 'climate' && action === 'temperature') {
        const t = Number(value);
        if (!Number.isFinite(t) || t < 4 || t > 35) throw new Error('Ungültige Temperatur');
        return { service: 'climate.set_temperature', data: { ...data, temperature: t } };
    }
    throw new Error(`Aktion „${action}“ ist für ${entityId} nicht erlaubt`);
}

export const configuredIds = (config) =>
    new Set((config?.smarthome?.tiles || []).map(t => t.entity_id).filter(Boolean));

/** Für die Auswahl in den Einstellungen: alle passenden Entities, sortiert. */
export function listSelectable(states) {
    return states
        .filter(s => DOMAINS[domainOf(s.entity_id)])
        .map(s => ({ entity_id: s.entity_id, name: s.attributes?.friendly_name || s.entity_id, domain: domainOf(s.entity_id), state: s.state }))
        .sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name, 'de'));
}
