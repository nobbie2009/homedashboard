import React, { useEffect, useState } from 'react';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import { ShieldAlert, BellRing, Home as HomeIcon, Plus, Trash2, CalendarRange, PlayCircle, PlugZap, Shield, Search, Video, ListChecks } from 'lucide-react';
import { useNotfall } from '../../hooks/useNotfall';
import type { NotfallShelter } from '../../contexts/ConfigContext';
import { useConfig, LageConfig, LageHaAction, GuardianConfig, CameraBoardConfig, FrigateConfig } from '../../contexts/ConfigContext';
import { GUARDIAN_STYLES } from '../../hooks/useGuardian';
import { useSecurity } from '../../contexts/SecurityContext';
import { getApiUrl, fetchWithTimeout } from '../../utils/api';

const inputClass = "bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 w-full focus:outline-none focus:border-blue-500";
const labelClass = "block text-sm text-slate-500 dark:text-slate-400 mb-1";
const checkClass = "w-5 h-5 rounded border-slate-600 text-blue-600 focus:ring-blue-500 focus:ring-offset-slate-900";
const btnClass = "px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm flex items-center gap-2";

const CRITICAL_PUSH_DATA = JSON.stringify({
    title: '{titel}',
    message: '{text}',
    data: {
        tag: 'lage',
        // iOS: kritischer Ton auch bei „Nicht stören“
        push: { sound: { name: 'default', critical: 1, volume: 1.0 }, 'interruption-level': 'critical' },
        // Android: Alarm-Kanal, sofort zustellen
        ttl: 0,
        priority: 'high',
        channel: 'alarm_stream',
        importance: 'high',
    },
}, null, 2);

/** Vorschläge passend zu dieser Installation. Entity-IDs bitte prüfen! */
export const DEFAULT_LAGE_ACTIONS: LageHaAction[] = [
    {
        id: 'jarvis-kueche', label: 'Jarvis-Ansage Küche', enabled: true, type: 'service',
        service: 'assist_satellite.announce',
        data: JSON.stringify({ entity_id: 'assist_satellite.jarvis_ku', message: '{ansage}' }, null, 2),
    },
    {
        id: 'jarvis-haus', label: 'Jarvis-Ansage ganzes Haus (Alternative)', enabled: false, type: 'service',
        service: 'script.jarvis_ansage_ueberall',
        data: JSON.stringify({ nachricht: '{ansage}', lautstaerke: 70 }, null, 2),
    },
    {
        id: 'led-wohnzimmer', label: 'Unterschrank-LED Wohnzimmer rot blinkend', enabled: true, type: 'blink',
        entity: 'light.unterschrankled', seconds: 60,
    },
    {
        id: 'fritzfon', label: 'FritzFon-Rundruf (OG)', enabled: true, type: 'service',
        service: 'script.fritzfonturklingwlruf', data: '{}',
    },
    {
        id: 'handy-kritisch', label: 'Kritische Benachrichtigung Handy', enabled: false, type: 'service',
        service: 'notify.mobile_app_DEIN_HANDY', data: CRITICAL_PUSH_DATA,
    },
];

const isValidJson = (s?: string) => {
    if (!s || !s.trim()) return true;
    try { JSON.parse(s); return true; } catch { return false; }
};

/** Entity-IDs, die eine Aktion benutzt – für die lesende Verbindungsprüfung. */
const entitiesOf = (a: LageHaAction): string[] => {
    if (a.type === 'blink') return a.entity ? [a.entity] : [];
    const out: string[] = [];
    if (a.service?.startsWith('script.')) out.push(a.service);
    try {
        const d = a.data ? JSON.parse(a.data) : {};
        if (typeof d.entity_id === 'string') out.push(d.entity_id);
    } catch { /* ignorieren */ }
    return out;
};

/**
 * part="lage": Lage-Index, Alarmierung, Guardian, Notfall, Kamera-Board, HA-Aktionen.
 * part="ha": nur der Home-Assistant-Zugang (für „Dienste & Zugänge“).
 */
export const LageAdmin: React.FC<{ part?: 'lage' | 'ha' }> = ({ part = 'lage' }) => {
    const { config, updateConfig } = useConfig();
    const { deviceId } = useSecurity();
    const lage: LageConfig = config.lage || {};
    const alarm = lage.alarm || {};
    const haCfg = alarm.ha || {};
    const actions: LageHaAction[] = haCfg.actions && haCfg.actions.length ? haCfg.actions : DEFAULT_LAGE_ACTIONS;

    const [haStatus, setHaStatus] = useState<{ url: string; configured: boolean; fromEnv: boolean } | null>(null);
    const [haUrl, setHaUrl] = useState('');
    const [haToken, setHaToken] = useState('');
    const [msg, setMsg] = useState<Record<string, string>>({});
    const [wikiText, setWikiText] = useState((lage.wikiArticles || []).join('\n'));

    const headers = { 'Content-Type': 'application/json', 'x-device-id': deviceId };
    const say = (key: string, text: string) => setMsg(m => ({ ...m, [key]: text }));

    const update = (partial: Partial<LageConfig>) => updateConfig({ lage: { ...lage, ...partial } });
    const updateAlarm = (partial: Partial<NonNullable<LageConfig['alarm']>>) => update({ alarm: { ...alarm, ...partial } });
    const updateHa = (partial: { enabled?: boolean; actions?: LageHaAction[] }) => updateAlarm({ ha: { ...haCfg, actions, ...partial } });
    const updateAction = (id: string, partial: Partial<LageHaAction>) =>
        updateHa({ actions: actions.map(a => (a.id === id ? { ...a, ...partial } : a)) });

    useEffect(() => {
        fetchWithTimeout(`${getApiUrl()}/api/lage/ha`, { headers: { 'x-device-id': deviceId } })
            .then(r => r.json())
            .then(s => { setHaStatus(s); setHaUrl(s.url || ''); })
            .catch(() => setHaStatus(null));
    }, [deviceId]);

    const post = async (path: string, body: unknown, key: string, timeout = 30000) => {
        say(key, '…');
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}${path}`, { method: 'POST', headers, body: JSON.stringify(body ?? {}) }, timeout);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
            return data;
        } catch (e) {
            say(key, `Fehler: ${(e as Error).message}`);
            return null;
        }
    };

    const saveHa = async () => {
        const d = await post('/api/lage/ha', { url: haUrl, token: haToken }, 'ha');
        if (d) { setHaStatus(d); setHaToken(''); say('ha', 'Gespeichert.'); }
    };

    const checkHa = async () => {
        const entities = [...new Set(actions.filter(a => a.enabled).flatMap(entitiesOf))];
        const d = await post('/api/lage/ha/check', { entities }, 'ha');
        if (d) {
            const lines = Object.entries(d.entities || {}).map(([id, r]: [string, any]) =>
                `${r.ok ? '✓' : '✗'} ${id}${r.ok ? ` (${r.name || r.state})` : ` – ${r.error}`}`);
            say('ha', [`Verbindung: ${d.message}`, ...lines].join('\n'));
        }
    };

    const testPopup = async () => {
        const d = await post('/api/lage/test-popup', {}, 'popup');
        if (d) say('popup', 'Test-Popup an alle Dashboards gesendet.');
    };

    const testAction = async (a: LageHaAction) => {
        if (!await confirmDialog(`„${a.label}“ wird jetzt WIRKLICH ausgelöst (Gerät, Ansage, Anruf …). Fortfahren?`, { danger: true })) return;
        const d = await post('/api/lage/test-action', { action: a, confirm: true }, a.id, 90000);
        if (d) say(a.id, `Ausgelöst: ${d.info}`);
    };

    const testAll = async () => {
        if (!await confirmDialog('Komplette Alarmkette als TEST auslösen? Push, Ansage, Licht und Telefon werden wirklich ausgelöst.', { danger: true })) return;
        const d = await post('/api/lage/test-alarm', { confirm: true }, 'all', 90000);
        if (d) say('all', d.results.map((r: any) => `${r.ok ? '✓' : '✗'} ${r.channel}${r.error ? ` – ${r.error}` : ''}`).join('\n'));
    };

    const kontext = lage.kontext || [];

    const guardian: GuardianConfig = config.guardian || {};
    const updateGuardian = (partial: Partial<GuardianConfig>) => updateConfig({ guardian: { ...guardian, ...partial } });
    const [candidates, setCandidates] = useState<{ entityId: string; name: string | null; state: string; level: number | null }[] | null>(null);
    const [guardianEntity, setGuardianEntity] = useState(guardian.entityId || '');
    const [modeCandidates, setModeCandidates] = useState<{ entityId: string; name: string | null; state: string }[] | null>(null);
    const [modeEntity, setModeEntity] = useState(guardian.modeEntityId || '');

    const discoverGuardian = async () => {
        const d = await post('/api/guardian/discover', {}, 'guardian');
        if (d) {
            setCandidates(d.candidates || []);
            setModeCandidates(d.modeCandidates || []);
            say('guardian', d.candidates?.length ? '' : 'Keine Entity mit „guardian“ oder „eskalation“ im Namen gefunden.');
        }
    };

    const camBoard: CameraBoardConfig = config.cameraBoard || {};
    const updateCamBoard = (partial: Partial<CameraBoardConfig>) => updateConfig({ cameraBoard: { ...camBoard, ...partial } });
    const [allCams, setAllCams] = useState<{ entityId: string; name: string; state: string }[] | null>(null);
    const discoverCams = async () => {
        say('cams', '…');
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/cameras/discover`, { headers: { 'x-device-id': deviceId } }, 30000);
            const d = await res.json();
            if (!res.ok || !d.success) throw new Error(d.error || `HTTP ${res.status}`);
            setAllCams(d.cameras);
            say('cams', d.cameras.length ? '' : 'Keine camera.*-Entities in Home Assistant gefunden.');
        } catch (e) {
            say('cams', `Fehler: ${(e as Error).message}`);
        }
    };
    const hiddenCams = camBoard.hidden || [];
    const frigateCfg: FrigateConfig = config.frigate || {};
    const updateFrigate = (partial: Partial<FrigateConfig>) => updateConfig({ frigate: { ...frigateCfg, ...partial } });
    const checkFrigate = async () => {
        const d = await post('/api/frigate/check', {}, 'frigate', 15000);
        if (d) say('frigate', `✓ Frigate erreichbar (Version ${d.version})`);
    };
    const notfallCfg = config.notfall || {};
    const { data: notfallData, reload: reloadNotfall } = useNotfall();
    const [notfallTab, setNotfallTab] = useState('abc');
    const [listText, setListText] = useState<Record<string, string>>({});
    const shelters: NotfallShelter[] = notfallCfg.shelters || notfallData?.shelters || [];
    const contacts = notfallCfg.contacts || notfallData?.contacts || [];
    const updateNotfall = (partial: Record<string, unknown>) => {
        updateConfig({ notfall: { ...notfallCfg, ...partial } });
        setTimeout(reloadNotfall, 800);
    };
    const currentText = (id: string) => {
        if (listText[id] !== undefined) return listText[id];
        if (notfallCfg.lists?.[id]) return notfallCfg.lists[id];
        const l = notfallData?.lists.find(x => x.id === id);
        return l ? l.sections.map(sec => `## ${sec.title}\n${sec.items.map(i => `- ${i.text}${i.note ? ` | ${i.note}` : ''}`).join('\n')}`).join('\n') : '';
    };
    const saveList = (id: string) => updateNotfall({ lists: { ...(notfallCfg.lists || {}), [id]: listText[id] ?? currentText(id) } });
    const resetListText = async (id: string) => {
        if (!await confirmDialog('Eigenen Text verwerfen und die Voreinstellung wiederherstellen?')) return;
        const lists = { ...(notfallCfg.lists || {}) };
        delete lists[id];
        setListText(t => { const n = { ...t }; delete n[id]; return n; });
        updateNotfall({ lists });
    };
    const setShelter = (i: number, partial: Partial<NotfallShelter>) =>
        updateNotfall({ shelters: shelters.map((s, j) => (j === i ? { ...s, ...partial } : s)) });
    const setContact = (i: number, partial: Partial<{ name: string; phone: string }>) =>
        updateNotfall({ contacts: contacts.map((c, j) => (j === i ? { ...c, ...partial } : c)) });

    const extras = lage.extras || {};
    const updateExtras = (partial: Partial<NonNullable<LageConfig['extras']>>) => update({ extras: { ...extras, ...partial } });

    return (
        <div className="space-y-10">
            {part === 'lage' && (
            <>
            {/* Allgemein */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5" /> Lage-Index
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Eigener, inoffizieller Indikator für die Gefahr von außen (LAGE 5 normal … LAGE 1 akut). Amtliche Warnungen
                    (NINA, BfS-Strahlung) setzen eine Untergrenze; Flugbewegungen (Flugbereitschaft, A400M, AWACS/Tanker an der Ostflanke),
                    Bundestag (Feeds + Sitzungskalender), NATO (News + Media Advisories), Tagesschau und Suchinteresse bilden die
                    Indikatoren. LAGE 1 ist nur über amtliche Quellen erreichbar.
                </p>
                <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
                    <label className="flex items-center gap-3">
                        <input type="checkbox" className={checkClass} checked={lage.enabled !== false} onChange={e => update({ enabled: e.target.checked })} />
                        <span>Lage-Index aktiv</span>
                    </label>
                    <label className="flex items-center gap-3">
                        <input type="checkbox" className={checkClass} checked={lage.showInHeader !== false} onChange={e => update({ showInHeader: e.target.checked })} />
                        <span>Button im Header (öffnet die Übersicht als Popup)</span>
                    </label>
                    <div>
                        <label className={labelClass}>Regionalschlüssel Landkreis (ARS, für NINA)</label>
                        <input className={inputClass} value={lage.ars || ''} placeholder="160620000000 (Landkreis Nordhausen)"
                            onChange={e => update({ ars: e.target.value || undefined })} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className={labelClass}>Breite (optional)</label>
                            <input type="number" step="0.01" className={inputClass} value={lage.lat ?? ''} placeholder="Wetter-Standort"
                                onChange={e => update({ lat: e.target.value === '' ? undefined : parseFloat(e.target.value) })} />
                        </div>
                        <div>
                            <label className={labelClass}>Länge (optional)</label>
                            <input type="number" step="0.01" className={inputClass} value={lage.lon ?? ''} placeholder="Wetter-Standort"
                                onChange={e => update({ lon: e.target.value === '' ? undefined : parseFloat(e.target.value) })} />
                        </div>
                    </div>
                    <div>
                        <label className={labelClass}>Strahlung: Umkreis (km)</label>
                        <input type="number" className={inputClass} value={lage.radiationRadiusKm ?? 100}
                            onChange={e => update({ radiationRadiusKm: parseInt(e.target.value, 10) || 100 })} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className={labelClass}>Warnschwelle µSv/h (→ LAGE 3)</label>
                            <input type="number" step="0.05" className={inputClass} value={lage.radiationWarn ?? 0.3}
                                onChange={e => update({ radiationWarn: parseFloat(e.target.value) || 0.3 })} />
                        </div>
                        <div>
                            <label className={labelClass}>Alarmschwelle µSv/h (→ LAGE 1)</label>
                            <input type="number" step="0.05" className={inputClass} value={lage.radiationAlarm ?? 0.8}
                                onChange={e => update({ radiationAlarm: parseFloat(e.target.value) || 0.8 })} />
                        </div>
                    </div>
                    <div className="md:col-span-2">
                        <label className={labelClass}>Wikipedia-Artikel für das Suchinteresse (einer pro Zeile, leer = Standardliste)</label>
                        <textarea rows={4} className={inputClass} value={wikiText}
                            placeholder={'Verteidigungsfall\nSchutzraum\nKaliumiodid\n…'}
                            onChange={e => setWikiText(e.target.value)}
                            onBlur={() => update({ wikiArticles: wikiText.split(/[\n,]/).map(s => s.trim()).filter(Boolean) })} />
                    </div>
                </div>
            </section>

            {/* Manuell & Kontext */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-4 flex items-center gap-2">
                    <CalendarRange className="w-5 h-5" /> Manuelle Stufe & Kontext
                </h3>
                <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
                    <div>
                        <label className={labelClass}>Manuelle Untergrenze</label>
                        <select className={inputClass} value={lage.manualLevel ?? ''}
                            onChange={e => update({ manualLevel: e.target.value ? parseInt(e.target.value, 10) : null })}>
                            <option value="">aus</option>
                            <option value="4">LAGE 4 – Auffällig</option>
                            <option value="3">LAGE 3 – Erhöht</option>
                            <option value="2">LAGE 2 – Angespannt</option>
                            <option value="1">LAGE 1 – Akut</option>
                        </select>
                    </div>
                    <div>
                        <label className={labelClass}>Begründung</label>
                        <input className={inputClass} value={lage.manualNote || ''} placeholder="z. B. Sirenenalarm gehört"
                            onChange={e => update({ manualNote: e.target.value })} />
                    </div>
                </div>
                <div className="mt-6 max-w-3xl">
                    <div className={labelClass}>
                        Kontext-Ereignisse (Manöver, Gipfel, Großlagen): im Zeitraum zählen Luft und Politik nur halb.
                    </div>
                    <div className="space-y-2">
                        {kontext.map(k => (
                            <div key={k.id} className="flex gap-2 items-center">
                                <input className={inputClass} value={k.label} placeholder="z. B. NATO-Manöver Steadfast"
                                    onChange={e => update({ kontext: kontext.map(x => x.id === k.id ? { ...x, label: e.target.value } : x) })} />
                                <input type="date" className={`${inputClass} w-44`} value={k.from}
                                    onChange={e => update({ kontext: kontext.map(x => x.id === k.id ? { ...x, from: e.target.value } : x) })} />
                                <input type="date" className={`${inputClass} w-44`} value={k.to}
                                    onChange={e => update({ kontext: kontext.map(x => x.id === k.id ? { ...x, to: e.target.value } : x) })} />
                                <button className="p-2 text-red-500" onClick={() => update({ kontext: kontext.filter(x => x.id !== k.id) })}>
                                    <Trash2 className="w-5 h-5" />
                                </button>
                            </div>
                        ))}
                        <button className={btnClass} onClick={() => {
                            const today = new Date().toISOString().slice(0, 10);
                            update({ kontext: [...kontext, { id: `k${Date.now()}`, label: '', from: today, to: today }] });
                        }}>
                            <Plus className="w-4 h-4" /> Ereignis hinzufügen
                        </button>
                    </div>
                </div>
            </section>

            {/* Alarmierung */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <BellRing className="w-5 h-5" /> Alarmierung
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Alarmiert wird beim Erreichen der Alarmstufe und bei jeder weiteren Verschlechterung – nicht wiederholt,
                    solange die Lage anhält. Das Popup auf den Dashboards erscheint immer; Push und Home Assistant nur,
                    wenn „Alarmierung aktiv“ eingeschaltet ist.
                </p>
                <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
                    <label className="flex items-center gap-3">
                        <input type="checkbox" className={checkClass} checked={alarm.enabled === true} onChange={e => updateAlarm({ enabled: e.target.checked })} />
                        <span className="font-semibold">Alarmierung aktiv (Push & Home Assistant)</span>
                    </label>
                    <div>
                        <label className={labelClass}>Alarm ab Stufe</label>
                        <select className={inputClass} value={alarm.minLevel ?? 2} onChange={e => updateAlarm({ minLevel: parseInt(e.target.value, 10) })}>
                            <option value={3}>LAGE 3 – Erhöht</option>
                            <option value={2}>LAGE 2 – Angespannt (empfohlen)</option>
                            <option value={1}>LAGE 1 – Akut</option>
                        </select>
                    </div>
                    <label className="flex items-center gap-3">
                        <input type="checkbox" className={checkClass} checked={alarm.popup !== false} onChange={e => updateAlarm({ popup: e.target.checked })} />
                        <span>Popup auf allen Dashboards</span>
                    </label>
                    <label className="flex items-center gap-3">
                        <input type="checkbox" className={checkClass} checked={alarm.push !== false} onChange={e => updateAlarm({ push: e.target.checked })} />
                        <span>Web-Push an FamilyHub-App (PWA)</span>
                    </label>
                    <div>
                        <label className={labelClass}>Sperrzeit nach Entwarnung (Stunden)</label>
                        <input type="number" className={inputClass} value={alarm.cooldownHours ?? 6}
                            onChange={e => updateAlarm({ cooldownHours: parseInt(e.target.value, 10) || 6 })} />
                    </div>
                    <div className="flex items-end gap-3">
                        <button className={btnClass} onClick={testPopup}>
                            <PlayCircle className="w-4 h-4" /> Popup testen (nur Bildschirme)
                        </button>
                    </div>
                    {msg.popup && <div className="md:col-span-2 text-xs font-mono text-slate-500">{msg.popup}</div>}
                </div>
            </section>

            {/* Jarvis-Guardian */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <Shield className="w-5 h-5" /> Jarvis-Guardian
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Zeigt die Eskalationsstufe (0–5) des Jarvis-Guardian aus Home Assistant als Button „GUARDIAN x“ neben „LAGE x“.
                    Nutzt den Home-Assistant-Zugang unten und liest nur. Ohne eingetragene Entity sucht der Server selbst nach
                    einer Entity mit „guardian“ bzw. „eskalation“ im Namen, deren Zustand eine Zahl von 0 bis 5 ist.
                </p>
                <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
                    <label className="flex items-center gap-3 md:col-span-2">
                        <input type="checkbox" className={checkClass} checked={guardian.enabled !== false} onChange={e => updateGuardian({ enabled: e.target.checked })} />
                        <span>Guardian-Stufe im Header anzeigen</span>
                    </label>
                    <div className="md:col-span-2">
                        <label className={labelClass}>Entity mit der Stufe (leer = automatisch suchen)</label>
                        <div className="flex gap-2">
                            <input className={inputClass} value={guardianEntity} placeholder="sensor.jarvis_guardian_stufe"
                                onChange={e => setGuardianEntity(e.target.value)}
                                onBlur={() => updateGuardian({ entityId: guardianEntity.trim() || undefined })} />
                            <button className={`${btnClass} whitespace-nowrap`} onClick={discoverGuardian}>
                                <Search className="w-4 h-4" /> In HA suchen
                            </button>
                        </div>
                    </div>
                    {msg.guardian && <div className="md:col-span-2 text-xs font-mono text-slate-500">{msg.guardian}</div>}
                    {candidates && candidates.length > 0 && (
                        <div className="md:col-span-2 space-y-1">
                            {candidates.map(c => (
                                <button key={c.entityId}
                                    className="w-full text-left flex items-center gap-3 rounded-lg px-3 py-2 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    onClick={() => { setGuardianEntity(c.entityId); updateGuardian({ entityId: c.entityId }); }}>
                                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                                        style={{ backgroundColor: c.level !== null ? GUARDIAN_STYLES[c.level].hex : '#64748b' }}>
                                        {c.level ?? '?'}
                                    </span>
                                    <span className="font-mono">{c.entityId}</span>
                                    <span className="text-slate-500 truncate">{c.name || ''} · {c.state}</span>
                                    {guardian.entityId === c.entityId && <span className="ml-auto text-emerald-500">✓ gewählt</span>}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="md:col-span-2">
                        <label className={labelClass}>Entity mit dem Modus, z. B. Tag/Nacht/Urlaub (optional, leer = automatisch suchen)</label>
                        <input className={inputClass} value={modeEntity} placeholder="input_select.jarvis_guardian_modus"
                            onChange={e => setModeEntity(e.target.value)}
                            onBlur={() => updateGuardian({ modeEntityId: modeEntity.trim() || undefined })} />
                    </div>
                    {modeCandidates && modeCandidates.length > 0 && (
                        <div className="md:col-span-2 space-y-1">
                            {modeCandidates.map(c => (
                                <button key={c.entityId}
                                    className="w-full text-left flex items-center gap-3 rounded-lg px-3 py-2 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    onClick={() => { setModeEntity(c.entityId); updateGuardian({ modeEntityId: c.entityId }); }}>
                                    <span className="font-mono">{c.entityId}</span>
                                    <span className="text-slate-500 truncate">{c.name || ''} · {c.state}</span>
                                    {guardian.modeEntityId === c.entityId && <span className="ml-auto text-emerald-500">✓ gewählt</span>}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="md:col-span-2">
                        <label className={labelClass}>
                            Eigene Namen je Stufe (optional – leer = Namen aus dem Guardian-Dashboard)
                        </label>
                        <div className="grid md:grid-cols-2 gap-2">
                            {[0, 1, 2, 3, 4, 5].map(l => (
                                <div key={l} className="flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                                        style={{ backgroundColor: GUARDIAN_STYLES[l].hex }}>{l}</span>
                                    <input className={inputClass} value={guardian.labels?.[String(l)] || ''} placeholder={GUARDIAN_STYLES[l].label}
                                        onChange={e => updateGuardian({ labels: { ...(guardian.labels || {}), [String(l)]: e.target.value } })} />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Notfall-Checklisten */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <ListChecks className="w-5 h-5" /> Notfall-Checklisten
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Seite „Checklisten“ im Lage-Board (und im LAGE-Alarm). Texte je Liste: <code>## Abschnitt</code>, darunter
                    <code> - Punkt</code> oder <code>- Punkt | Hinweis</code>. Haken bleiben erhalten, solange der Text eines Punkts gleich bleibt.
                </p>
                <div className="max-w-3xl space-y-6">
                    <div>
                        <div className="flex gap-2 mb-2">
                            {(notfallData?.lists || []).map(l => (
                                <button key={l.id} onClick={() => setNotfallTab(l.id)}
                                    className={`${btnClass} ${notfallTab === l.id ? '!bg-blue-600 text-white' : ''}`}>
                                    {l.title}{notfallCfg.lists?.[l.id] ? ' ✎' : ''}
                                </button>
                            ))}
                        </div>
                        <textarea className={`${inputClass} font-mono text-xs h-72`} value={currentText(notfallTab)}
                            onChange={e => setListText(t => ({ ...t, [notfallTab]: e.target.value }))} />
                        <div className="flex gap-2 mt-2">
                            <button className={btnClass} onClick={() => saveList(notfallTab)}>Speichern</button>
                            {notfallCfg.lists?.[notfallTab] && <button className={btnClass} onClick={() => resetListText(notfallTab)}>Voreinstellung wiederherstellen</button>}
                        </div>
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className={labelClass}>Unterkünfte / Ausweichquartiere</label>
                            <button className={btnClass} onClick={() => updateNotfall({ shelters: [...shelters, { id: `u${Date.now()}`, name: 'Neue Unterkunft', kind: 'Ausweichquartier' }] })}>
                                <Plus className="w-4 h-4" /> Hinzufügen
                            </button>
                        </div>
                        <div className="space-y-3">
                            {shelters.map((s, i) => (
                                <div key={s.id || i} className="grid md:grid-cols-6 gap-2 rounded-lg p-3 bg-slate-100 dark:bg-slate-800/60">
                                    <input className={`${inputClass} md:col-span-3`} defaultValue={s.name} placeholder="Name" onBlur={e => setShelter(i, { name: e.target.value })} />
                                    <input className={`${inputClass} md:col-span-2`} defaultValue={s.kind || ''} placeholder="Art (Schutzraum, Familie …)" onBlur={e => setShelter(i, { kind: e.target.value })} />
                                    <button className={`${btnClass} justify-center`} title="Entfernen"
                                        onClick={async () => (await confirmDialog(`„${s.name}“ entfernen?`, { danger: true })) && updateNotfall({ shelters: shelters.filter((_, j) => j !== i) })}>
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                    <input className={`${inputClass} md:col-span-3`} defaultValue={s.address || ''} placeholder="Adresse (für die Route)" onBlur={e => setShelter(i, { address: e.target.value })} />
                                    <input className={`${inputClass} md:col-span-2`} defaultValue={s.phone || ''} placeholder="Telefon" onBlur={e => setShelter(i, { phone: e.target.value })} />
                                    <input className={inputClass} defaultValue={s.places || ''} placeholder="Plätze" onBlur={e => setShelter(i, { places: e.target.value })} />
                                    <select className={`${inputClass} md:col-span-2`} value={s.pets === true ? 'ja' : s.pets === false ? 'nein' : '?'}
                                        onChange={e => setShelter(i, { pets: e.target.value === 'ja' ? true : e.target.value === 'nein' ? false : null })}>
                                        <option value="?">Katzen: unklar</option>
                                        <option value="ja">Katzen willkommen</option>
                                        <option value="nein">keine Haustiere</option>
                                    </select>
                                    <input className={`${inputClass} md:col-span-4`} defaultValue={s.note || ''} placeholder="Hinweis" onBlur={e => setShelter(i, { note: e.target.value })} />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="flex items-center gap-3 text-sm">
                            <input type="checkbox" className={checkClass} checked={notfallCfg.autoPrint?.enabled !== false}
                                onChange={e => updateNotfall({ autoPrint: { ...notfallCfg.autoPrint, enabled: e.target.checked } })} />
                            Notfallmappe automatisch drucken bei LAGE 2/1 oder Spannungs-/Verteidigungsfall
                            (erneut bei Verschärfung; ist der Drucker aus, wird beim nächsten Lage-Abruf nachgedruckt)
                        </label>
                        <label className="flex items-center gap-3 text-sm">
                            <input type="checkbox" className={checkClass} checked={notfallCfg.autoPrint?.vorrat !== false}
                                onChange={e => updateNotfall({ autoPrint: { ...notfallCfg.autoPrint, vorrat: e.target.checked } })} />
                            Fehlenden Notvorrat mitdrucken
                        </label>
                        <label className="flex items-center gap-3 text-sm">
                            <input type="checkbox" className={checkClass} checked={notfallCfg.autoPrint?.nina !== false}
                                onChange={e => updateNotfall({ autoPrint: { ...notfallCfg.autoPrint, nina: e.target.checked } })} />
                            NINA-Bevölkerungswarnungen drucken: jede neue Warnung für die Region (ohne Wetter) und bundesweite Warnungen
                            einzeln mit Volltext und Handlungsempfehlung, unabhängig von der Lage-Stufe; in der Notfallmappe als erster Zettel
                        </label>
                    </div>

                    <div>
                        <label className={labelClass}>Eigene Posten für den Notvorrat (je Zeile: Gruppe | Name | Menge | Einheit). Personen, Katzen und Tage stellt ihr direkt auf der Seite ein.</label>
                        <textarea className={`${inputClass} font-mono text-xs h-24`} defaultValue={notfallCfg.vorratExtra || ''}
                            placeholder={'Katzen | Wurmkur | 2 | Tabletten\nKinder | Spiele / Bücher | 3 | Stück'}
                            onBlur={e => updateNotfall({ vorratExtra: e.target.value.trim() || undefined })} />
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className={labelClass}>Notruf und Kontakte</label>
                            <button className={btnClass} onClick={() => updateNotfall({ contacts: [...contacts, { name: 'Neuer Kontakt', phone: '' }] })}>
                                <Plus className="w-4 h-4" /> Hinzufügen
                            </button>
                        </div>
                        <div className="space-y-2">
                            {contacts.map((c, i) => (
                                <div key={`${c.name}-${i}`} className="flex gap-2">
                                    <input className={inputClass} defaultValue={c.name} placeholder="Name" onBlur={e => setContact(i, { name: e.target.value })} />
                                    <input className={`${inputClass} max-w-[200px]`} defaultValue={c.phone} placeholder="Telefon" onBlur={e => setContact(i, { phone: e.target.value })} />
                                    <button className={btnClass} title="Entfernen" onClick={() => updateNotfall({ contacts: contacts.filter((_, j) => j !== i) })}>
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Lage-Board */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5" /> Lage-Board (Zusatzquellen)
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Nur Anzeige auf dem Board, fließen nicht in die LAGE-Stufe: Netzfrequenz, Pegelstände (PEGELONLINE, Bundeswasserstraßen),
                    Erdbeben (USGS), Katastrophen-Alarme (GDACS) und Cyber-Warnungen (CERT-Bund).
                </p>
                <div className="grid md:grid-cols-3 gap-4 max-w-3xl">
                    <div className="md:col-span-3">
                        <label className={labelClass}>Eigene Quelle Netzfrequenz (optional – leer = automatisch: Energy-Charts, netzfrequenz.info, netzfrequenzmessung.de; JSON, XML oder Text mit Hz-Wert)</label>
                        <input className={inputClass} defaultValue={extras.gridUrl || ''} placeholder="automatisch"
                            onBlur={e => updateExtras({ gridUrl: e.target.value.trim() || undefined })} />
                    </div>
                    <div>
                        <label className={labelClass}>Pegel-Umkreis (km)</label>
                        <input type="number" min={10} max={300} className={inputClass} value={extras.pegelRadiusKm ?? 100}
                            onChange={e => updateExtras({ pegelRadiusKm: Number(e.target.value) || 100 })} />
                    </div>
                    <div>
                        <label className={labelClass}>Erdbeben ab Magnitude</label>
                        <input type="number" min={4.5} max={9} step={0.5} className={inputClass} value={extras.quakeMinMag ?? 4.5}
                            onChange={e => updateExtras({ quakeMinMag: Number(e.target.value) || 4.5 })} />
                    </div>
                </div>
            </section>

            {/* Kamera-Board */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <Video className="w-5 h-5" /> Kamera-Board
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Seite „Kameras“: alle Kameras aus Home Assistant mit Guardian-Stufe, Flutlicht, Sirenen, PTZ, Modus und ALARMFALL.
                    Kameras, Sirenen (siren.*), Flutlichter (Name mit Flutlicht/Spotlight/Scheinwerfer), PTZ-Knöpfe und Guardian-Skripte
                    (Name mit „alarmfall“/„guardian“) werden automatisch erkannt. Sirene, ALARMFALL und Moduswechsel brauchen die Admin-PIN. Kameras anordnen, ausblenden und die Guardian-Knöpfe beschriften geht direkt auf der Seite „Kameras“ über „Anordnen“.
                </p>
                <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
                    <label className="flex items-center gap-3">
                        <input type="checkbox" className={checkClass} checked={camBoard.enabled !== false} onChange={e => updateCamBoard({ enabled: e.target.checked })} />
                        <span>Kamera-Board aktiv</span>
                    </label>
                    <div>
                        <label className={labelClass}>Kachel-Aktualisierung (Sekunden)</label>
                        <input type="number" min={1} max={30} className={inputClass} value={camBoard.snapshotSec ?? 2}
                            onChange={e => updateCamBoard({ snapshotSec: Number(e.target.value) || 2 })} />
                    </div>
                    <div className="md:col-span-2">
                        <button className={btnClass} onClick={discoverCams}><Search className="w-4 h-4" /> Kameras in HA anzeigen</button>
                        {msg.cams && <div className="mt-2 text-xs font-mono text-slate-500">{msg.cams}</div>}
                    </div>
                    {allCams && allCams.length > 0 && (
                        <div className="md:col-span-2 space-y-1">
                            <div className="text-xs text-slate-500">Haken = auf dem Board zeigen (Wetterradar und Schnappschuss-Kameras sind automatisch ausgeblendet; Standard-/Hochauflösung werden zusammengelegt).</div>
                            {allCams.map(c => (
                                <label key={c.entityId} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm bg-slate-100 dark:bg-slate-800">
                                    <input type="checkbox" className={checkClass} checked={!hiddenCams.includes(c.entityId)}
                                        onChange={e => updateCamBoard({ hidden: e.target.checked ? hiddenCams.filter(h => h !== c.entityId) : [...hiddenCams, c.entityId] })} />
                                    <span className="font-mono">{c.entityId}</span>
                                    <span className="text-slate-500 truncate">{c.name} · {c.state}</span>
                                </label>
                            ))}
                        </div>
                    )}
                    <div className="md:col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <label className={labelClass}>
                            Frigate-URL für die KI-Erkennungen (z. B. http://192.168.1.10:5000). Port 5000 ist der interne API-Port ohne Login –
                            beim Frigate-Add-on in Home Assistant unter „Netzwerk“ freigeben. Leer = Leiste ausgeblendet.
                        </label>
                        <div className="flex gap-2">
                            <input className={inputClass} defaultValue={frigateCfg.url || ''} placeholder="http://192.168.1.10:5000"
                                onBlur={e => updateFrigate({ url: e.target.value.trim() || undefined })} />
                            <button className={`${btnClass} whitespace-nowrap`} onClick={checkFrigate}><PlugZap className="w-4 h-4" /> Prüfen</button>
                        </div>
                        {msg.frigate && <div className="mt-1 text-xs font-mono text-slate-500">{msg.frigate}</div>}
                    </div>
                    <div className="md:col-span-2">
                        <label className={labelClass}>Objekte (kommagetrennt, Frigate-Namen: person, car, dog, cat, bicycle, motorcycle, package …)</label>
                        <input className={inputClass} defaultValue={(frigateCfg.labels || ['person', 'car']).join(', ')}
                            onBlur={e => updateFrigate({ labels: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} />
                    </div>
                    <div className="md:col-span-2">
                        <label className={labelClass}>Kameras nach Namen ausblenden, samt Sirene, Licht und PTZ (kommagetrennt; leer lassen = Voreinstellung „Aussen“, „-“ = keine)</label>
                        <input className={inputClass} defaultValue={camBoard.hiddenNames ? camBoard.hiddenNames.join(', ') || '-' : ''} placeholder="Aussen"
                            onBlur={e => {
                                const v = e.target.value.trim();
                                updateCamBoard({ hiddenNames: v === '' ? undefined : v === '-' ? [] : v.split(',').map(x => x.trim()).filter(Boolean) });
                            }} />
                    </div>
                    <div className="md:col-span-2">
                        <label className={labelClass}>Doppelte Kameras zusammenlegen, je Zeile „Name oder Entity = Zielkamera“ (leer = Voreinstellung „Generic_ONVIF-001 = Front Door“, „-“ = keine)</label>
                        <textarea className={`${inputClass} font-mono text-xs h-20`} placeholder="Generic_ONVIF-001 = Front Door"
                            defaultValue={camBoard.merge ? Object.entries(camBoard.merge).map(([k, v]) => `${k} = ${v}`).join('\n') || '-' : ''}
                            onBlur={e => {
                                const v = e.target.value.trim();
                                if (v === '') return updateCamBoard({ merge: undefined });
                                const m: Record<string, string> = {};
                                if (v !== '-') for (const line of v.split('\n')) { const [k, t] = line.split('=').map(x => x.trim()); if (k && t) m[k] = t; }
                                updateCamBoard({ merge: m });
                            }} />
                    </div>
                    <div className="md:col-span-2">
                        <label className={labelClass}>Weitere Bedienelemente (Entity-IDs, kommagetrennt – z. B. Scheinwerfer vorn, Hauslichter)</label>
                        <input className={inputClass} defaultValue={(camBoard.extraControls || []).join(', ')} placeholder="light.scheinwerfer_vorn, switch.hoflicht"
                            onBlur={e => updateCamBoard({ extraControls: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} />
                    </div>
                </div>
            </section>
            {/* Home-Assistant-Aktionen bei Alarm */}
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <HomeIcon className="w-5 h-5" /> Home-Assistant-Aktionen bei Alarm
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Den Zugang (URL und Token) richtest du unter „Dienste &amp; Zugänge → Home Assistant“ ein.
                </p>
                <label className="flex items-center gap-3 max-w-3xl">
                        <input type="checkbox" className={checkClass} checked={haCfg.enabled === true} onChange={e => updateHa({ enabled: e.target.checked })} />
                        <span className="font-semibold">Home-Assistant-Aktionen bei Alarm ausführen</span>
                    </label>

                <div className="space-y-4 mt-6 max-w-3xl">
                    <div className="text-sm text-slate-500 dark:text-slate-400">
                        Platzhalter in den Daten: <code>{'{titel}'}</code> <code>{'{text}'}</code> <code>{'{ansage}'}</code> <code>{'{stufe}'}</code>.
                        Die Vorschläge sind auf dieses Haus zugeschnitten – Entity-IDs bitte mit „Verbindung prüfen“ kontrollieren.
                    </div>
                    {actions.map(a => (
                        <div key={a.id} className="rounded-xl border border-slate-300 dark:border-slate-700 p-4 space-y-3">
                            <div className="flex items-center gap-3">
                                <input type="checkbox" className={checkClass} checked={a.enabled} onChange={e => updateAction(a.id, { enabled: e.target.checked })} />
                                <input className={`${inputClass} font-semibold`} value={a.label} onChange={e => updateAction(a.id, { label: e.target.value })} />
                                <select className={`${inputClass} w-40`} value={a.type} onChange={e => updateAction(a.id, { type: e.target.value as LageHaAction['type'] })}>
                                    <option value="service">Dienst</option>
                                    <option value="blink">Licht blinken</option>
                                </select>
                                <button className="p-2 text-red-500" title="Entfernen" onClick={() => updateHa({ actions: actions.filter(x => x.id !== a.id) })}>
                                    <Trash2 className="w-5 h-5" />
                                </button>
                            </div>
                            {a.type === 'blink' ? (
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="col-span-2">
                                        <label className={labelClass}>Licht-Entity</label>
                                        <input className={inputClass} value={a.entity || ''} placeholder="light.unterschrankled" onChange={e => updateAction(a.id, { entity: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Sekunden blinken</label>
                                        <input type="number" className={inputClass} value={a.seconds ?? 60} onChange={e => updateAction(a.id, { seconds: parseInt(e.target.value, 10) || 60 })} />
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div>
                                        <label className={labelClass}>Dienst</label>
                                        <input className={inputClass} value={a.service || ''} placeholder="script.fritzfonturklingwlruf" onChange={e => updateAction(a.id, { service: e.target.value })} />
                                    </div>
                                    <div>
                                        <label className={labelClass}>Daten (JSON) {!isValidJson(a.data) && <span className="text-red-500">– ungültiges JSON</span>}</label>
                                        <textarea rows={Math.min(14, (a.data || '').split('\n').length + 1)} className={`${inputClass} font-mono text-xs`}
                                            value={a.data || ''} onChange={e => updateAction(a.id, { data: e.target.value })} />
                                    </div>
                                </>
                            )}
                            <div className="flex items-center gap-3">
                                <button className={btnClass} onClick={() => testAction(a)}>
                                    <PlayCircle className="w-4 h-4" /> Einzeln auslösen (echt)
                                </button>
                                {msg[a.id] && <span className="text-xs font-mono text-slate-500">{msg[a.id]}</span>}
                            </div>
                        </div>
                    ))}
                    <div className="flex flex-wrap gap-3">
                        <button className={btnClass} onClick={() => updateHa({
                            actions: [...actions, { id: `a${Date.now()}`, label: 'Neue Aktion', enabled: false, type: 'service', service: '', data: '{}' }],
                        })}>
                            <Plus className="w-4 h-4" /> Aktion hinzufügen
                        </button>
                        <button className={btnClass} onClick={async () => {
                            if (await confirmDialog('Aktionen auf die Vorschläge zurücksetzen?')) updateHa({ actions: DEFAULT_LAGE_ACTIONS });
                        }}>
                            Vorschläge wiederherstellen
                        </button>
                        <button className={`${btnClass} !bg-red-600 !text-white hover:!bg-red-700`} onClick={testAll}>
                            <BellRing className="w-4 h-4" /> Komplette Alarmkette testen (echt)
                        </button>
                    </div>
                    {msg.all && <pre className="text-xs font-mono text-slate-500 whitespace-pre-wrap">{msg.all}</pre>}
                </div>
            </section>
            </>
            )}
            {part === 'ha' && (
            <section>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-2">
                    <HomeIcon className="w-5 h-5" /> Home Assistant – API-Zugang
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-3xl">
                    Zugang über einen Long-Lived-Token (HA → Profil → Sicherheit). Der Token liegt nur auf dem Server
                    und wird nie an die Tablets ausgeliefert. „Verbindung prüfen“ liest nur – es wird nichts ausgelöst.
                </p>
                <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
                    <div>
                        <label className={labelClass}>Home-Assistant-URL</label>
                        <input className={inputClass} value={haUrl} placeholder="http://homeassistant.local:8123" onChange={e => setHaUrl(e.target.value)} />
                    </div>
                    <div>
                        <label className={labelClass}>Token {haStatus?.configured ? '(gespeichert – leer lassen zum Behalten)' : ''}</label>
                        <input type="password" className={inputClass} value={haToken} placeholder="eyJ…" onChange={e => setHaToken(e.target.value)} />
                    </div>
                    <div className="md:col-span-2 flex flex-wrap gap-3 items-center">
                        <button className={btnClass} onClick={saveHa}>Zugang speichern</button>
                        <button className={btnClass} onClick={checkHa}><PlugZap className="w-4 h-4" /> Verbindung prüfen (nur lesend)</button>
                        <span className="text-xs text-slate-500">
                            {haStatus ? (haStatus.configured ? `eingerichtet${haStatus.fromEnv ? ' (aus .env)' : ''}` : 'nicht eingerichtet') : ''}
                        </span>
                    </div>
                    {msg.ha && <pre className="md:col-span-2 text-xs font-mono text-slate-500 whitespace-pre-wrap">{msg.ha}</pre>}
                </div>
            </section>
            )}
        </div>
    );
};

export default LageAdmin;
