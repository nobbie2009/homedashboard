import React from 'react';
import clsx from 'clsx';
import { Home, Lightbulb, Power, Fan, ToggleLeft, Blinds, Thermometer, Play, Sparkles, Gauge, Activity, ChevronUp, ChevronDown, Square, Minus, Plus, LayoutGrid, Globe } from 'lucide-react';
import { useConfig, SmartHomeTile } from '../../contexts/ConfigContext';
import { useSecurity } from '../../contexts/SecurityContext';
import { getApiUrl } from '../../utils/api';
import { Skeleton } from '../../components/Skeleton';

interface TileState {
    entity_id: string;
    domain: string;
    name: string;
    state: string;
    unavailable: boolean;
    control: 'toggle' | 'run' | 'cover' | 'climate' | 'none';
    brightness?: number;
    position?: number;
    current?: number | null;
    target?: number | null;
    step?: number;
    min?: number;
    max?: number;
    unit?: string;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
    light: Lightbulb, switch: Power, fan: Fan, input_boolean: ToggleLeft, cover: Blinds,
    climate: Thermometer, script: Play, scene: Sparkles, sensor: Gauge, binary_sensor: Activity,
};

const POLL_MS = 10000;

/** Eigene Kacheln für ausgewählte Geräte; das HA-Dashboard bleibt als zweiter Reiter. */
export const SmartHomeView: React.FC = () => {
    const { config } = useConfig();
    const tiles = config.smarthome?.tiles || [];
    const hasDashboard = !!config.haUrl && config.smarthome?.showDashboard !== false;
    // Ohne Wahl: Kacheln, wenn welche eingerichtet sind (Config kommt asynchron)
    const [chosen, setView] = React.useState<'tiles' | 'dashboard' | null>(null);
    const view = !hasDashboard ? 'tiles' : !tiles.length ? 'dashboard' : chosen ?? 'tiles';

    if (!tiles.length && !config.haUrl) {
        return (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-4 text-center">
                <Home className="w-16 h-16 opacity-50" />
                <h2 className="text-2xl font-semibold">Noch keine Geräte eingerichtet</h2>
                <p className="text-lg max-w-xl">Unter Einstellungen → Dienste &amp; Zugänge → Home Assistant wählst du Lichter, Heizungen, Rollos oder Szenen für diese Seite aus.</p>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col gap-4 min-h-0">
            {tiles.length > 0 && hasDashboard && (
                <div className="flex-none flex gap-2 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 self-start">
                    {([['tiles', 'Steuerung', LayoutGrid], ['dashboard', 'HA-Dashboard', Globe]] as const).map(([id, label, Icon]) => (
                        <button key={id} onClick={() => setView(id)}
                            className={clsx('flex items-center gap-2 px-6 min-h-[48px] rounded-xl text-lg font-semibold transition active:scale-95',
                                view === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60')}>
                            <Icon className="w-6 h-6" /> {label}
                        </button>
                    ))}
                </div>
            )}
            <div className="flex-1 min-h-0">
                {view === 'tiles' && tiles.length > 0 ? <TileBoard tiles={tiles} /> : (
                    <div className="h-full w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50">
                        <iframe src={config.haUrl} className="w-full h-full border-0" title="Home Assistant Dashboard"
                            allow="fullscreen; microphone; camera; geolocation"
                            sandbox="allow-forms allow-modals allow-popups allow-presentation allow-same-origin allow-scripts" />
                    </div>
                )}
            </div>
        </div>
    );
};

const TileBoard: React.FC<{ tiles: SmartHomeTile[] }> = ({ tiles }) => {
    const { deviceId } = useSecurity();
    const [states, setStates] = React.useState<Record<string, TileState> | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [busy, setBusy] = React.useState<string | null>(null);

    const load = React.useCallback(async () => {
        try {
            const r = await fetch(`${getApiUrl()}/api/smarthome/states`, { headers: { 'x-device-id': deviceId } });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'Fehler');
            setStates(Object.fromEntries((d.states as TileState[]).map(s => [s.entity_id, s])));
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }, [deviceId]);

    React.useEffect(() => {
        load();
        const id = setInterval(load, POLL_MS);
        return () => clearInterval(id);
    }, [load, tiles.length]);

    const act = async (entity_id: string, action: string, value?: number) => {
        setBusy(entity_id);
        try {
            const r = await fetch(`${getApiUrl()}/api/smarthome/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-device-id': deviceId },
                body: JSON.stringify({ entity_id, action, value }),
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'Fehler');
            if (d.state) setStates(prev => ({ ...(prev || {}), [entity_id]: d.state }));
            setTimeout(load, 1500);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(null);
        }
    };

    // Nach Raum gruppieren, Reihenfolge wie eingerichtet
    const groups: { room: string; items: SmartHomeTile[] }[] = [];
    for (const t of tiles) {
        const room = t.room?.trim() || 'Weitere';
        let g = groups.find(x => x.room === room);
        if (!g) { g = { room, items: [] }; groups.push(g); }
        g.items.push(t);
    }
    const single = groups.length === 1;

    return (
        <div className="h-full overflow-y-auto custom-scrollbar space-y-6 pb-4">
            {error && <div className="ui-card border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-300 px-5 py-3 text-lg">Home Assistant: {error}</div>}
            {groups.map(g => (
                <section key={g.room}>
                    {!single && <h2 className="text-xl font-bold text-slate-600 dark:text-slate-300 mb-3 px-1">{g.room}</h2>}
                    <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                        {g.items.map(t => {
                            const s = states?.[t.entity_id];
                            if (!states) return <Skeleton key={t.entity_id} className="h-40 rounded-2xl" />;
                            return <Tile key={t.entity_id} tile={t} s={s} busy={busy === t.entity_id} act={act} />;
                        })}
                    </div>
                </section>
            ))}
        </div>
    );
};

const Tile: React.FC<{ tile: SmartHomeTile; s?: TileState; busy: boolean; act: (id: string, action: string, value?: number) => void }> = ({ tile, s, busy, act }) => {
    const domain = tile.entity_id.split('.')[0];
    const Icon = ICONS[domain] || Power;
    const name = tile.label || s?.name || tile.entity_id;
    const on = s && ['on', 'open', 'heat', 'cool', 'auto', 'heat_cool'].includes(s.state);
    const off = !s || s.unavailable;

    const btn = 'flex-1 min-h-[52px] rounded-xl flex items-center justify-center bg-white/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 active:scale-95 transition disabled:opacity-40';

    const statusText = (() => {
        if (!s) return 'nicht gefunden';
        if (s.unavailable) return 'nicht erreichbar';
        switch (s.control) {
            case 'toggle': return s.state === 'on' ? (s.brightness ? `An · ${s.brightness} %` : 'An') : 'Aus';
            case 'cover': return s.position != null ? `${s.position} % offen` : ({ open: 'Offen', closed: 'Geschlossen', opening: 'Öffnet …', closing: 'Schließt …' } as Record<string, string>)[s.state] || s.state;
            case 'climate': return s.current != null ? `Ist ${s.current.toLocaleString('de-DE')} °C` : s.state;
            case 'run': return 'Antippen zum Starten';
            default: return s.state === 'on' ? 'Aktiv' : s.state === 'off' ? 'Ruhig' : `${s.state}${s.unit ? ` ${s.unit}` : ''}`;
        }
    })();

    const tappable = s && !s.unavailable && (s.control === 'toggle' || s.control === 'run');

    return (
        <div
            role={tappable ? 'button' : undefined}
            onClick={tappable && !busy ? () => act(tile.entity_id, s!.control === 'run' ? 'run' : 'toggle') : undefined}
            className={clsx('rounded-2xl border p-5 flex flex-col gap-3 min-h-[160px] transition select-none',
                on && s?.control === 'toggle'
                    ? 'bg-amber-50 border-amber-300 dark:bg-amber-400/15 dark:border-amber-400/50'
                    : 'bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:border-slate-700',
                tappable && 'cursor-pointer active:scale-[0.98]',
                off && 'opacity-60',
                busy && 'animate-pulse')}
        >
            <div className="flex items-start justify-between gap-2">
                <Icon className={clsx('w-9 h-9', on ? 'text-amber-500 dark:text-amber-300' : 'text-slate-400')} />
                {s?.control === 'none' && domain === 'sensor' && !s.unavailable && (
                    <div className="text-3xl font-bold tabular-nums">{s.state}<span className="text-lg font-medium text-slate-500 ml-1">{s.unit}</span></div>
                )}
            </div>
            <div className="mt-auto">
                <div className="text-xl font-bold leading-tight">{name}</div>
                {!(s?.control === 'none' && domain === 'sensor') && <div className="text-base text-slate-500 dark:text-slate-400">{statusText}</div>}
            </div>
            {s && !s.unavailable && s.control === 'cover' && (
                <div className="flex gap-2">
                    <button className={btn} disabled={busy} onClick={() => act(tile.entity_id, 'open')} aria-label="Öffnen"><ChevronUp className="w-6 h-6" /></button>
                    <button className={btn} disabled={busy} onClick={() => act(tile.entity_id, 'stop')} aria-label="Stopp"><Square className="w-5 h-5" /></button>
                    <button className={btn} disabled={busy} onClick={() => act(tile.entity_id, 'close')} aria-label="Schließen"><ChevronDown className="w-6 h-6" /></button>
                </div>
            )}
            {s && !s.unavailable && s.control === 'climate' && s.target != null && (
                <div className="flex items-center gap-2">
                    <button className={btn} disabled={busy} onClick={() => act(tile.entity_id, 'temperature', Math.max(s.min ?? 5, s.target! - (s.step || 0.5)))} aria-label="Kälter"><Minus className="w-6 h-6" /></button>
                    <div className="min-w-[5rem] text-center text-2xl font-bold tabular-nums">{s.target.toLocaleString('de-DE')}°</div>
                    <button className={btn} disabled={busy} onClick={() => act(tile.entity_id, 'temperature', Math.min(s.max ?? 30, s.target! + (s.step || 0.5)))} aria-label="Wärmer"><Plus className="w-6 h-6" /></button>
                </div>
            )}
        </div>
    );
};

export default SmartHomeView;
