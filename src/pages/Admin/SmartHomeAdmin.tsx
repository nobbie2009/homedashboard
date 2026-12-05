import React from 'react';
import clsx from 'clsx';
import { ChevronUp, ChevronDown, Trash2, Plus, RefreshCw, Search } from 'lucide-react';
import { useConfig, SmartHomeTile } from '../../contexts/ConfigContext';
import { useSecurity } from '../../contexts/SecurityContext';
import { getApiUrl } from '../../utils/api';

interface Selectable { entity_id: string; name: string; domain: string; state: string }

const DOMAIN_LABEL: Record<string, string> = {
    light: 'Licht', switch: 'Schalter', fan: 'Lüfter', input_boolean: 'Helfer', cover: 'Rollo',
    climate: 'Heizung', script: 'Skript', scene: 'Szene', sensor: 'Sensor', binary_sensor: 'Melder',
};
const btn = 'p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30';
const input = 'bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500';

/** Kacheln für die SmartHome-Seite: Geräte aus HA auswählen, benennen, Raum setzen, sortieren. */
export const SmartHomeAdmin: React.FC = () => {
    const { config, updateConfig } = useConfig();
    const { deviceId } = useSecurity();
    const tiles = config.smarthome?.tiles || [];
    const [entities, setEntities] = React.useState<Selectable[] | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [query, setQuery] = React.useState('');

    const save = (next: SmartHomeTile[]) => updateConfig({ smarthome: { ...config.smarthome, tiles: next } });
    const patch = (i: number, p: Partial<SmartHomeTile>) => save(tiles.map((t, j) => (j === i ? { ...t, ...p } : t)));
    const move = (i: number, dir: -1 | 1) => {
        const list = [...tiles]; const j = i + dir;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]]; save(list);
    };

    const load = React.useCallback(async () => {
        setError(null);
        try {
            const r = await fetch(`${getApiUrl()}/api/smarthome/entities`, { headers: { 'x-device-id': deviceId } });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'Fehler');
            setEntities(d.entities);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }, [deviceId]);
    React.useEffect(() => { load(); }, [load]);

    const chosen = new Set(tiles.map(t => t.entity_id));
    const q = query.trim().toLowerCase();
    const candidates = (entities || [])
        .filter(e => !chosen.has(e.entity_id))
        .filter(e => !q || e.name.toLowerCase().includes(q) || e.entity_id.includes(q) || (DOMAIN_LABEL[e.domain] || '').toLowerCase().includes(q))
        .slice(0, 60);
    const nameOf = (id: string) => entities?.find(e => e.entity_id === id)?.name;

    return (
        <section className="space-y-4">
            <div>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-1">SmartHome-Seite: Geräte</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                    Diese Geräte erscheinen als große Kacheln. Lichter und Schalter schalten per Antippen, Rollos haben Auf/Stopp/Ab,
                    Heizungen −/+. Nur hier ausgewählte Geräte lassen sich vom Board aus schalten. Nutzt den Home-Assistant-Zugang weiter unten.
                </p>
            </div>

            <label className="flex items-center gap-3">
                <input type="checkbox" className="w-5 h-5" checked={config.smarthome?.showDashboard !== false}
                    onChange={e => updateConfig({ smarthome: { ...config.smarthome, showDashboard: e.target.checked } })} />
                <span>HA-Dashboard (URL oben) zusätzlich als Reiter zeigen</span>
            </label>

            <div className="space-y-2">
                {tiles.length === 0 && <div className="text-sm text-slate-500">Noch keine Geräte gewählt.</div>}
                {tiles.map((t, i) => (
                    <div key={t.entity_id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 px-3 py-2.5">
                        <div className="flex gap-1">
                            <button className={btn} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Nach oben"><ChevronUp className="w-4 h-4" /></button>
                            <button className={btn} disabled={i === tiles.length - 1} onClick={() => move(i, 1)} aria-label="Nach unten"><ChevronDown className="w-4 h-4" /></button>
                        </div>
                        <div className="min-w-[12rem] flex-1">
                            <div className="font-semibold">{t.label || nameOf(t.entity_id) || t.entity_id}</div>
                            <div className="text-xs text-slate-500 font-mono">{t.entity_id}</div>
                        </div>
                        <input className={clsx(input, 'w-44')} placeholder="Eigener Name" value={t.label || ''} onChange={e => patch(i, { label: e.target.value || undefined })} />
                        <input className={clsx(input, 'w-36')} placeholder="Raum" list="smarthome-rooms" value={t.room || ''} onChange={e => patch(i, { room: e.target.value || undefined })} />
                        <button className={btn} onClick={() => save(tiles.filter((_, j) => j !== i))} aria-label="Entfernen"><Trash2 className="w-4 h-4" /></button>
                    </div>
                ))}
                <datalist id="smarthome-rooms">
                    {[...new Set(tiles.map(t => t.room).filter(Boolean))].map(r => <option key={r} value={r} />)}
                </datalist>
            </div>

            <div className="rounded-xl border border-slate-300/60 dark:border-slate-700 p-4 space-y-3">
                <div className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-slate-400" />
                    <input className={clsx(input, 'flex-1')} placeholder="Gerät suchen (Name, Typ oder Entity-ID)" value={query} onChange={e => setQuery(e.target.value)} />
                    <button className={btn} onClick={load} aria-label="Neu laden"><RefreshCw className="w-4 h-4" /></button>
                </div>
                {error && <div className="text-sm text-red-500">Home Assistant: {error}</div>}
                {!entities && !error && <div className="text-sm text-slate-500">Lade Geräte …</div>}
                <div className="flex flex-wrap gap-2 max-h-72 overflow-y-auto custom-scrollbar">
                    {candidates.map(e => (
                        <button key={e.entity_id} onClick={() => save([...tiles, { entity_id: e.entity_id }])}
                            className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                            title={e.entity_id}>
                            <Plus className="w-4 h-4" />
                            <span className="text-xs font-semibold text-slate-500">{DOMAIN_LABEL[e.domain]}</span>
                            {e.name}
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
};
