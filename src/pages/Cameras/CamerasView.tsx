import React from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
    Shield, Siren, Lightbulb, LightbulbOff, RefreshCw, X, VideoOff, ChevronLeft, ChevronRight,
    ChevronUp, ChevronDown, Square, Home, Maximize2, AlertTriangle, Circle, Zap, Pencil, Eye, EyeOff, Check, Info,
} from 'lucide-react';
import { useConfig } from '../../contexts/ConfigContext';
import { useKiosk } from '../../contexts/KioskContext';
import { useGuardian, GUARDIAN_STYLES } from '../../hooks/useGuardian';
import {
    useCameraBoard, cameraSnapshotUrl, cameraStreamUrl, BoardCamera, BoardSwitch, ActionRequest, PtzDir, CameraBoardData,
} from '../../hooks/useCameraBoard';
import { PinConfirmOverlay } from '../../components/overlays/PinConfirmOverlay';
import { useFrigate, FrigateEvent, frigateMediaUrl } from '../../hooks/useFrigate';
import { DetectionStrip, DetectionModal, eventMatchesCam, LabelIcon, labelDe, labelColor, ago } from './Detections';

const fmtTime = (ts?: number | null) => ts
    ? new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null;

/**
 * Kachelbild: lädt das nächste Einzelbild im Hintergrund und tauscht erst,
 * wenn es fertig ist – so flackert nichts und ein Hänger bleibt sichtbar.
 */
const SnapshotImage: React.FC<{ entityId: string; deviceId: string; intervalSec: number; className?: string; onStale?: (stale: boolean) => void }> = ({ entityId, deviceId, intervalSec, className, onStale }) => {
    const [src, setSrc] = React.useState<string | null>(null);
    const [failed, setFailed] = React.useState(false);

    React.useEffect(() => {
        let disposed = false;
        let timer: ReturnType<typeof setTimeout>;
        let fails = 0;
        const next = () => {
            if (disposed) return;
            // Unsichtbarer Tab: nicht laden
            if (document.hidden) { timer = setTimeout(next, intervalSec * 1000); return; }
            const url = cameraSnapshotUrl(entityId, deviceId, Date.now());
            const img = new Image();
            img.onload = () => {
                if (disposed) return;
                fails = 0;
                setSrc(url);
                setFailed(false);
                onStale?.(false);
                timer = setTimeout(next, intervalSec * 1000);
            };
            img.onerror = () => {
                if (disposed) return;
                fails++;
                if (fails >= 2) { setFailed(true); onStale?.(true); }
                timer = setTimeout(next, Math.min(30, intervalSec * (fails + 1)) * 1000);
            };
            img.src = url;
        };
        next();
        return () => { disposed = true; clearTimeout(timer); };
    }, [entityId, deviceId, intervalSec, onStale]);

    if (!src) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                {failed ? <VideoOff className="w-8 h-8 mb-2" /> : <RefreshCw className="w-6 h-6 mb-2 animate-spin" />}
                <span className="text-xs">{failed ? 'Kein Bild' : 'Verbinde …'}</span>
            </div>
        );
    }
    return <img src={src} alt="" className={clsx(className, failed && 'opacity-40 grayscale')} draggable={false} />;
};

const PtzPad: React.FC<{ dirs: Partial<Record<PtzDir, string>>; run: (entityId: string) => void }> = ({ dirs, run }) => {
    const btn = (dir: PtzDir, Icon: React.ElementType, label: string) => dirs[dir] ? (
        <button
            key={dir}
            onClick={() => run(dirs[dir]!)}
            className="w-12 h-12 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white"
            title={label}
        >
            <Icon className="w-6 h-6" />
        </button>
    ) : <span key={dir} className="w-12 h-12" />;
    return (
        <div className="grid grid-cols-3 gap-1.5 p-2 rounded-2xl bg-black/50 backdrop-blur">
            <span />{btn('up', ChevronUp, 'Hoch')}<span />
            {btn('left', ChevronLeft, 'Links')}{dirs.stop ? btn('stop', Square, 'Stopp') : btn('home', Home, 'Startposition')}{btn('right', ChevronRight, 'Rechts')}
            <span />{btn('down', ChevronDown, 'Runter')}{dirs.stop && dirs.home ? btn('home', Home, 'Startposition') : <span />}
        </div>
    );
};

const SwitchButton: React.FC<{ sw: BoardSwitch; kind: 'light' | 'siren'; onAct: (sw: BoardSwitch, on: boolean) => void; compact?: boolean }> = ({ sw, kind, onAct, compact }) => {
    const on = sw.state === 'on';
    const Icon = kind === 'siren' ? Siren : on ? Lightbulb : LightbulbOff;
    return (
        <button
            disabled={!sw.available}
            onClick={() => onAct(sw, !on)}
            className={clsx(
                'flex items-center gap-2 rounded-xl border font-medium transition active:scale-95 disabled:opacity-40',
                compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2.5 text-sm w-full',
                on
                    ? kind === 'siren' ? 'bg-red-600 border-red-500 text-white animate-pulse' : 'bg-amber-400 border-amber-300 text-slate-900'
                    : 'bg-cyan-500/5 border-cyan-500/25 text-cyan-100 hover:bg-cyan-500/15'
            )}
            title={`${sw.name}: ${on ? 'an' : 'aus'}`}
        >
            <Icon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
            <span className="truncate">{compact ? (kind === 'siren' ? 'Sirene' : 'Licht') : sw.name}</span>
            {!compact && <span className="ml-auto text-[11px] uppercase opacity-80">{sw.available ? (on ? 'an' : 'aus') : 'offline'}</span>}
        </button>
    );
};

const CameraTile: React.FC<{
    cam: BoardCamera; deviceId: string; intervalSec: number; ring: string | null;
    lights: BoardSwitch[]; sirens: BoardSwitch[]; lastEvent?: FrigateEvent;
    onOpen: () => void; onSwitch: (sw: BoardSwitch, on: boolean, kind: 'light' | 'siren') => void;
    edit?: { onLeft?: () => void; onRight?: () => void; onHide: () => void };
}> = ({ cam, deviceId, intervalSec, ring, lights, sirens, lastEvent, onOpen, onSwitch, edit }) => {
    // KI-Treffer der letzten 10 Minuten am Bild zeigen
    const recent = lastEvent && lastEvent.start && (lastEvent.active || Date.now() - lastEvent.start < 600000) ? lastEvent : null;
    const [stale, setStale] = React.useState(false);
    const [now, setNow] = React.useState(Date.now());
    React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
    return (
        <div
            className="hud-panel relative overflow-hidden bg-black aspect-video group"
            style={recent?.active ? { boxShadow: `0 0 0 3px ${labelColor(recent.label)}, 0 0 24px ${labelColor(recent.label)}` } : ring ? { boxShadow: `0 0 0 3px ${ring}` } : undefined}
        >
            <button className="absolute inset-0" onClick={onOpen} aria-label={`${cam.name} im Vollbild`}>
                {cam.available
                    ? <SnapshotImage entityId={cam.entityId} deviceId={deviceId} intervalSec={intervalSec} onStale={setStale} className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex flex-col items-center justify-center text-slate-500"><VideoOff className="w-8 h-8 mb-2" /><span className="text-xs">offline</span></div>}
            </button>
            <div className="absolute top-0 inset-x-0 p-2 flex items-center gap-2 bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
                <span className="hud-title text-[11px] truncate min-w-0">CAM · {cam.name}</span>
                {cam.recording && <span className="flex-shrink-0 flex items-center gap-1 text-[10px] font-bold text-red-400"><Circle className="w-2.5 h-2.5 fill-red-500 text-red-500 animate-pulse" />REC</span>}
                {stale && <span className="text-[10px] font-bold text-amber-400">KEIN BILD</span>}
                {recent && (
                    <span className={clsx('flex-shrink-0 whitespace-nowrap flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold', recent.active && 'hud-blink')} style={{ color: labelColor(recent.label) }}>
                        <LabelIcon label={recent.label} className="w-3 h-3" />{labelDe(recent.label).toUpperCase()} · {recent.active ? 'JETZT' : ago(recent.start)}
                    </span>
                )}
                <span className="ml-auto flex-shrink-0 text-[11px] font-mono text-white/70">{new Date(now).toLocaleTimeString('de-DE')}</span>
            </div>
            <div className="absolute bottom-0 inset-x-0 p-2 flex items-center gap-1.5 bg-gradient-to-t from-black/80 to-transparent">
                {lights.map(l => <SwitchButton key={l.entityId} sw={l} kind="light" compact onAct={(sw, on) => onSwitch(sw, on, 'light')} />)}
                {sirens.map(s => <SwitchButton key={s.entityId} sw={s} kind="siren" compact onAct={(sw, on) => onSwitch(sw, on, 'siren')} />)}
                <button onClick={onOpen} className="ml-auto p-1.5 rounded-lg bg-black/40 text-white/80 hover:text-white" title="Vollbild">
                    <Maximize2 className="w-4 h-4" />
                </button>
            </div>
            {edit && (
                <div className="absolute inset-0 z-10 bg-black/60 flex items-center justify-center gap-3">
                    <button disabled={!edit.onLeft} onClick={edit.onLeft} title="Nach vorn"
                        className="w-14 h-14 rounded-2xl bg-white/15 hover:bg-white/25 disabled:opacity-25 text-white flex items-center justify-center">
                        <ChevronLeft className="w-8 h-8" />
                    </button>
                    <button onClick={edit.onHide} title="Ausblenden"
                        className="h-14 px-4 rounded-2xl bg-red-600/80 hover:bg-red-600 text-white font-bold flex items-center gap-2">
                        <EyeOff className="w-6 h-6" /> Ausblenden
                    </button>
                    <button disabled={!edit.onRight} onClick={edit.onRight} title="Nach hinten"
                        className="w-14 h-14 rounded-2xl bg-white/15 hover:bg-white/25 disabled:opacity-25 text-white flex items-center justify-center">
                        <ChevronRight className="w-8 h-8" />
                    </button>
                </div>
            )}
        </div>
    );
};

type Pending = { req: ActionRequest; title: string; subtitle?: string };

/**
 * Kamera-Board: alle Kameras ums Haus mit Jarvis-Guardian-Stufe,
 * Flutlichtern, Sirenen, Modus und ALARMFALL.
 */
export const CamerasView: React.FC = () => {
    const { data, error, reload, act, deviceId } = useCameraBoard();
    const { snapshot: guardian, refresh: refreshGuardian } = useGuardian();
    const [openIdx, setOpenIdx] = React.useState<number | null>(null);
    const [pending, setPending] = React.useState<Pending | null>(null);
    const [pinError, setPinError] = React.useState('');
    const [pinLoading, setPinLoading] = React.useState(false);
    const [toast, setToast] = React.useState<{ text: string; error?: boolean } | null>(null);
    const [busy, setBusy] = React.useState(false);
    const { data: frigate } = useFrigate(40);
    const [detail, setDetail] = React.useState<FrigateEvent | null>(null);
    const camEvents = (cam: BoardCamera) => (frigate?.events || []).filter(e => eventMatchesCam(e, cam));
    const { config, updateConfig } = useConfig();
    const { isLocked, unlock } = useKiosk();
    const [editing, setEditing] = React.useState(false);
    const [unlockAsk, setUnlockAsk] = React.useState(false);
    const [unlockError, setUnlockError] = React.useState('');
    const boardCfg = config.cameraBoard || {};

    const saveBoard = async (patch: Partial<NonNullable<typeof config.cameraBoard>>) => {
        await updateConfig({ cameraBoard: { ...boardCfg, ...patch } });
        setTimeout(() => reload(true), 300);
    };
    const startEdit = () => {
        if (isLocked) { setUnlockError(''); setUnlockAsk(true); return; }
        setEditing(true);
    };

    React.useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 3500);
        return () => clearTimeout(t);
    }, [toast]);

    const run = React.useCallback(async (req: ActionRequest, okText?: string) => {
        try {
            await act(req);
            if (okText) setToast({ text: okText });
            return true;
        } catch (e) {
            setToast({ text: (e as Error).message, error: true });
            return false;
        }
    }, [act]);

    const confirmPin = async (pin: string) => {
        if (!pending) return;
        setPinLoading(true);
        setPinError('');
        try {
            await act({ ...pending.req, pin });
            setToast({ text: `${pending.title} – ausgeführt` });
            setPending(null);
        } catch (e) {
            setPinError((e as Error).message);
        } finally {
            setPinLoading(false);
        }
    };

    const onSwitch = (sw: BoardSwitch, on: boolean, kind: 'light' | 'siren') => {
        if (kind === 'siren' && on) {
            setPinError('');
            setPending({ req: { entityId: sw.entityId, op: 'on' }, title: 'Sirene auslösen?', subtitle: sw.name });
            return;
        }
        run({ entityId: sw.entityId, op: on ? 'on' : 'off' }, `${sw.name}: ${on ? 'an' : 'aus'}`);
    };

    const level = guardian?.level ?? null;
    const gst = level !== null ? GUARDIAN_STYLES[level] : null;
    const labelFor = (l: number) => guardian?.labels?.[String(l)]?.trim() || GUARDIAN_STYLES[l].label;
    const ring = level !== null && level >= 2 ? GUARDIAN_STYLES[level].hex : null;

    const cams = data?.cameras || [];
    const ctl: CameraBoardData['controls'] = data?.controls || { sirens: [], lights: [], actions: [], ptz: {}, mode: null };
    const camLights = (id: string) => ctl.lights.filter(l => l.camera === id);
    const camSirens = (id: string) => ctl.sirens.filter(s => s.camera === id);
    const anyLightOn = ctl.lights.some(l => l.state === 'on');
    const cols = cams.length <= 1 ? 'grid-cols-1' : cams.length <= 4 ? 'grid-cols-2' : 'grid-cols-2 xl:grid-cols-3';

    const move = (i: number, dir: -1 | 1) => {
        const ids = cams.map(c => c.entityId);
        const j = i + dir;
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        saveBoard({ order: ids });
    };
    const hideCam = (c: BoardCamera) => saveBoard({ hiddenCams: [...new Set([...(boardCfg.hiddenCams || []), c.entityId])] });
    const showCam = (entityId: string) => saveBoard({ hiddenCams: (boardCfg.hiddenCams || []).filter(id => id !== entityId) });
    const hiddenCams = data?.hiddenCameras || [];

    const allLights = async (on: boolean) => {
        const targets = ctl.lights.filter(l => l.available && (l.state === 'on') !== on);
        for (const l of targets) await run({ entityId: l.entityId, op: on ? 'on' : 'off' });
        setToast({ text: `${targets.length} Licht(er) ${on ? 'an' : 'aus'}` });
    };

    const open = openIdx !== null ? cams[openIdx] : null;

    React.useEffect(() => {
        if (openIdx === null) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpenIdx(null);
            if (e.key === 'ArrowRight') setOpenIdx(i => (i === null ? null : (i + 1) % cams.length));
            if (e.key === 'ArrowLeft') setOpenIdx(i => (i === null ? null : (i - 1 + cams.length) % cams.length));
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [openIdx, cams.length]);

    return (
        <div className="hud hud-mono min-h-full p-3 flex flex-col gap-3" style={{ ['--hud' as string]: gst && level !== null && level >= 2 ? gst.hex : '#22d3ee' }}>
            {/* Kopf: Guardian-Lage */}
            <div className="flex flex-wrap items-stretch gap-3">
                <div
                    className={clsx('hud-panel flex items-center gap-4 px-5 py-3 flex-1 min-w-[280px]', level !== null && level >= 4 && 'animate-pulse')}
                    style={{ background: gst ? `linear-gradient(90deg, ${gst.hex}33, rgba(2,12,24,.85))` : undefined, borderColor: gst?.hex }}
                >
                    <Shield className="w-9 h-9 flex-shrink-0" style={{ color: gst?.hex }} />
                    <div className="min-w-0">
                        <div className="hud-title">Jarvis-Guardian · Perimeter</div>
                        <div className="text-2xl font-black leading-tight hud-glow" style={{ color: gst?.hex }}>
                            {level !== null ? `Stufe ${level} · ${labelFor(level)}` : guardian?.error || 'Stufe wird geladen …'}
                        </div>
                        <div className="text-xs text-cyan-200/60 truncate">
                            {gst?.action}
                            {guardian?.since ? ` · seit ${fmtTime(guardian.since)}` : ''}
                        </div>
                    </div>
                    <div className="ml-auto hidden md:flex gap-1">
                        {[0, 1, 2, 3, 4, 5].map(l => (
                            <span key={l}
                                className={clsx('w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white', l !== level && 'opacity-30')}
                                style={{ backgroundColor: GUARDIAN_STYLES[l].hex, boxShadow: l === level ? `0 0 12px ${GUARDIAN_STYLES[l].hex}` : undefined }}
                                title={labelFor(l)}
                            >{l}</span>
                        ))}
                    </div>
                </div>

                {ctl.mode && (
                    <div className="hud-panel px-4 py-3">
                        <div className="hud-title mb-1.5">Modus</div>
                        <div className="flex flex-wrap gap-1.5">
                            {ctl.mode.options.map(o => (
                                <button key={o}
                                    onClick={() => {
                                        if (o === ctl.mode!.state) return;
                                        setPinError('');
                                        setPending({ req: { entityId: ctl.mode!.entityId, op: 'select', option: o }, title: `Modus „${o}“?`, subtitle: ctl.mode!.name });
                                    }}
                                    className={clsx('hud-btn px-3 py-1.5 text-xs', o === ctl.mode!.state && 'bg-cyan-500/30 text-white shadow-[0_0_12px_rgba(34,211,238,.5)]')}
                                >{o}</button>
                            ))}
                        </div>
                    </div>
                )}
                {!ctl.mode && guardian?.mode && (
                    <div className="hud-panel px-4 py-3">
                        <div className="hud-title">Modus</div>
                        <div className="text-lg font-bold">{guardian.mode}</div>
                    </div>
                )}

                <button
                    onClick={() => editing ? setEditing(false) : startEdit()}
                    className={clsx('hud-btn px-4 flex items-center gap-2 text-sm', editing && 'bg-cyan-500/30 text-white')}
                    title={editing ? 'Fertig' : 'Kameras anordnen und ausblenden'}
                >
                    {editing ? <><Check className="w-5 h-5" /> Fertig</> : <><Pencil className="w-5 h-5" /> Anordnen</>}
                </button>

                <button
                    onClick={async () => { setBusy(true); try { await Promise.all([reload(true), refreshGuardian()]); } finally { setBusy(false); } }}
                    className="hud-btn px-4"
                    title="Neu laden"
                >
                    <RefreshCw className={clsx('w-6 h-6', busy && 'animate-spin')} />
                </button>
            </div>

            {(error || data?.error) && (
                <div className="hud-panel flex items-center gap-2 px-4 py-2 text-amber-300 text-sm">
                    <AlertTriangle className="w-4 h-4" /> {data?.error || error}
                </div>
            )}

            <div className="flex-1 min-h-0 flex gap-4">
                {/* Kameras */}
                <div className="flex-1 min-w-0 overflow-y-auto">
                    {cams.length === 0 && data?.haConfigured && (
                        <div className="h-full flex flex-col items-center justify-center text-cyan-200/50">
                            <VideoOff className="w-10 h-10 mb-2" /> Keine Kameras in Home Assistant gefunden
                        </div>
                    )}
                    <div className={clsx('grid gap-3', cols)}>
                        {cams.map((c, i) => (
                            <CameraTile key={c.entityId} cam={c} deviceId={deviceId} intervalSec={data?.snapshotSec || 2} ring={ring}
                                lights={camLights(c.entityId)} sirens={camSirens(c.entityId)} lastEvent={camEvents(c)[0]}
                                onOpen={() => setOpenIdx(i)} onSwitch={onSwitch}
                                edit={editing ? {
                                    onLeft: i > 0 ? () => move(i, -1) : undefined,
                                    onRight: i < cams.length - 1 ? () => move(i, 1) : undefined,
                                    onHide: () => hideCam(c),
                                } : undefined} />
                        ))}
                    </div>
                    {editing && (
                        <div className="hud-panel mt-3 p-3">
                            <div className="hud-title mb-2">Ausgeblendete Kameras</div>
                            {hiddenCams.length === 0
                                ? <div className="text-sm text-cyan-200/60">Keine. Tippe auf einer Kachel auf „Ausblenden“, um sie hier abzulegen.</div>
                                : (
                                    <div className="flex flex-wrap gap-2">
                                        {hiddenCams.map(h => (
                                            <button key={h.entityId} onClick={() => showCam(h.entityId)} className="hud-btn px-3 py-2 text-sm flex items-center gap-2">
                                                <Eye className="w-4 h-4" /> {h.name} einblenden
                                                {!h.available && <span className="text-[10px] text-amber-300">offline</span>}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            {(boardCfg.order?.length || 0) > 0 && (
                                <button onClick={() => saveBoard({ order: [] })} className="mt-3 text-xs text-cyan-200/70 underline">
                                    Reihenfolge zurücksetzen (automatisch sortieren)
                                </button>
                            )}
                        </div>
                    )}
                    <div className="mt-3">
                        <DetectionStrip data={frigate} cameras={cams} deviceId={deviceId} onSelect={setDetail} />
                    </div>
                </div>

                {/* Bedienung */}
                <aside className="w-72 flex-shrink-0 overflow-y-auto space-y-4">
                    {ctl.actions.length > 0 && (
                        <section className="space-y-2">
                            <h3 className="hud-title">Guardian</h3>
                            {ctl.actions.map(a => (
                                <button key={a.entityId}
                                    disabled={!a.available}
                                    onClick={() => {
                                        if (a.critical) {
                                            setPinError('');
                                            setPending({ req: { entityId: a.entityId, op: 'press' }, title: `${a.name}?`, subtitle: 'Löst sofort alle Lichter und Meldungen aus' });
                                        } else {
                                            run({ entityId: a.entityId, op: 'press' }, `${a.name} – ausgeführt`);
                                        }
                                    }}
                                    className={clsx('w-full flex items-center gap-2 px-3 py-3 rounded-xl font-bold text-sm border active:scale-95 disabled:opacity-40',
                                        a.critical ? 'bg-fuchsia-700/80 border-fuchsia-400 text-white hover:bg-fuchsia-600 shadow-[0_0_18px_rgba(217,70,239,.55)] uppercase tracking-wider' : 'hud-btn')}
                                >
                                    {a.critical ? <Zap className="w-5 h-5 flex-shrink-0" /> : <Shield className="w-5 h-5 flex-shrink-0" />}
                                    <span className="min-w-0 text-left">
                                        <span className="block truncate">{a.name}</span>
                                        {a.description && (
                                            <span className={clsx('block text-[11px] font-normal normal-case tracking-normal leading-snug whitespace-normal',
                                                a.critical ? 'text-white/85' : 'text-cyan-200/70')}>{a.description}</span>
                                        )}
                                    </span>
                                    {a.critical && <span className="ml-auto flex-shrink-0 text-[10px] font-normal normal-case tracking-normal opacity-80">PIN</span>}
                                </button>
                            ))}
                            {editing && (
                                <div className="hud-panel p-3 space-y-3">
                                    <div className="hud-title flex items-center gap-1"><Info className="w-3.5 h-3.5" /> Knöpfe beschriften</div>
                                    {ctl.actions.map(a => (
                                        <div key={a.entityId} className="space-y-1">
                                            <div className="text-[10px] font-mono text-cyan-200/50">{a.entityId}</div>
                                            <input defaultValue={a.name} placeholder="Name"
                                                className="w-full bg-black/40 border border-cyan-500/30 rounded-lg px-2 py-1.5 text-sm text-white"
                                                onBlur={e => {
                                                    const v = e.target.value.trim();
                                                    const names = { ...(boardCfg.names || {}) };
                                                    if (v) names[a.entityId] = v; else delete names[a.entityId];
                                                    if (v !== a.name) saveBoard({ names });
                                                }} />
                                            <textarea defaultValue={boardCfg.descriptions?.[a.entityId] ?? a.description ?? ''} placeholder="Was passiert beim Drücken?" rows={2}
                                                className="w-full bg-black/40 border border-cyan-500/30 rounded-lg px-2 py-1.5 text-xs text-white"
                                                onBlur={e => {
                                                    const v = e.target.value.trim();
                                                    const descriptions = { ...(boardCfg.descriptions || {}) };
                                                    if (v) descriptions[a.entityId] = v; else delete descriptions[a.entityId];
                                                    if (v !== (a.description || '')) saveBoard({ descriptions });
                                                }} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {ctl.lights.length > 0 && (
                        <section className="space-y-2">
                            <div className="flex items-center justify-between">
                                <h3 className="hud-title">Flutlicht</h3>
                                <button onClick={() => allLights(!anyLightOn)} className="hud-btn px-2 py-0.5 text-[10px]">
                                    {anyLightOn ? 'alle aus' : 'alle an'}
                                </button>
                            </div>
                            {ctl.lights.map(l => <SwitchButton key={l.entityId} sw={l} kind="light" onAct={(sw, on) => onSwitch(sw, on, 'light')} />)}
                        </section>
                    )}

                    {ctl.sirens.length > 0 && (
                        <section className="space-y-2">
                            <h3 className="hud-title">Sirenen <span className="normal-case tracking-normal text-cyan-200/50">(nur mit PIN)</span></h3>
                            {ctl.sirens.map(s => <SwitchButton key={s.entityId} sw={s} kind="siren" onAct={(sw, on) => onSwitch(sw, on, 'siren')} />)}
                        </section>
                    )}

                    <section className="hud-panel p-3 text-xs text-cyan-200/70 space-y-1.5">
                        {level !== null && gst && (
                            <>
                                <div className="hud-title">Wann Stufe {level}?</div>
                                <div>{gst.when}</div>
                            </>
                        )}
                        <div className="pt-1">Sirene nie automatisch, nur per Knopf. Eigenes Kennzeichen oder Heimkehr &lt; 10 min → eine Stufe weniger.</div>
                    </section>
                </aside>
            </div>

            {/* Vollbild */}
            {open && createPortal(
                <div className="fixed inset-0 z-[9000]" onClick={() => setOpenIdx(null)}>
                <div className="hud hud-mono w-full h-full flex flex-col !rounded-none">
                    <div className="flex items-center gap-3 p-3 text-white" onClick={e => e.stopPropagation()}>
                        <span className="hud-title text-base">CAM · {open.name} · LIVE</span>
                        {open.recording && <span className="text-red-400 text-xs font-bold hud-blink">● REC</span>}
                        {gst && <span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ backgroundColor: gst.hex }}>GUARDIAN {level}</span>}
                        <span className="text-xs text-white/50 font-mono">{open.hdEntityId || open.entityId}</span>
                        <div className="ml-auto flex items-center gap-2">
                            {camLights(open.entityId).map(l => <SwitchButton key={l.entityId} sw={l} kind="light" compact onAct={(sw, on) => onSwitch(sw, on, 'light')} />)}
                            {camSirens(open.entityId).map(s => <SwitchButton key={s.entityId} sw={s} kind="siren" compact onAct={(sw, on) => onSwitch(sw, on, 'siren')} />)}
                            <button className="p-2 rounded-lg hover:bg-white/10" onClick={() => setOpenIdx(null)} title="Schließen"><X className="w-7 h-7" /></button>
                        </div>
                    </div>
                    <div className="relative flex-1 min-h-0 flex items-center justify-center">
                        <img
                            key={open.entityId}
                            src={cameraStreamUrl(open.hdEntityId || open.entityId, deviceId)}
                            alt={open.name}
                            className="w-full h-full object-contain"
                            onClick={e => e.stopPropagation()}
                        />
                        {/* Zielkreuz */}
                        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-40" viewBox="0 0 100 100" preserveAspectRatio="none">
                            <g stroke="#22d3ee" strokeWidth="0.15" fill="none" vectorEffect="non-scaling-stroke">
                                <line x1="47" y1="50" x2="49" y2="50" /><line x1="51" y1="50" x2="53" y2="50" />
                                <line x1="50" y1="46.5" x2="50" y2="49" /><line x1="50" y1="51" x2="50" y2="53.5" />
                                <path d="M3 8 V3 H8 M92 3 H97 V8 M97 92 V97 H92 M8 97 H3 V92" />
                            </g>
                        </svg>
                        {cams.length > 1 && (
                            <>
                                <button className="absolute left-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white"
                                    onClick={e => { e.stopPropagation(); setOpenIdx(i => (i! - 1 + cams.length) % cams.length); }}>
                                    <ChevronLeft className="w-8 h-8" />
                                </button>
                                <button className="absolute right-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white"
                                    onClick={e => { e.stopPropagation(); setOpenIdx(i => (i! + 1) % cams.length); }}>
                                    <ChevronRight className="w-8 h-8" />
                                </button>
                            </>
                        )}
                        {camEvents(open).length > 0 && (
                            <div className="absolute left-6 bottom-6 flex gap-2 max-w-[60%] overflow-x-auto" onClick={e => e.stopPropagation()}>
                                {camEvents(open).slice(0, 6).map(ev => (
                                    <button key={ev.id} onClick={() => setDetail(ev)}
                                        className={clsx('flex-shrink-0 w-32 rounded-md overflow-hidden border bg-black text-left', ev.active ? 'border-red-500' : 'border-cyan-500/30')}>
                                        <img src={frigateMediaUrl(ev.id, 'thumbnail', deviceId)} alt="" className="w-full h-16 object-cover" />
                                        <div className="px-1.5 py-0.5 text-[10px] font-bold" style={{ color: labelColor(ev.label) }}>
                                            {labelDe(ev.label).toUpperCase()} · <span className="text-cyan-200/80 font-normal">{ago(ev.start)}</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                        {ctl.ptz[open.entityId] && (
                            <div className="absolute right-6 bottom-6" onClick={e => e.stopPropagation()}>
                                <PtzPad dirs={ctl.ptz[open.entityId]} run={id => run({ entityId: id, op: 'press' })} />
                            </div>
                        )}
                    </div>
                </div>
                </div>,
                document.body
            )}

            {detail && (
                <DetectionModal ev={detail} deviceId={deviceId} onClose={() => setDetail(null)}
                    camName={cams.find(c => eventMatchesCam(detail, c))?.name || detail.camera} />
            )}

            {/* über dem Vollbild (z 9000) */}
            {createPortal(
                <div style={{ position: 'relative', zIndex: 9600 }}>
                    <PinConfirmOverlay
                        active={unlockAsk}
                        title="Kameras anordnen"
                        subtitle="Admin-PIN eingeben"
                        onConfirm={(pin) => {
                            if (unlock(pin)) { setUnlockAsk(false); setEditing(true); }
                            else setUnlockError('Falsche PIN');
                        }}
                        onCancel={() => setUnlockAsk(false)}
                        error={unlockError}
                    />
                    <PinConfirmOverlay
                        active={!!pending}
                        title={pending?.title || ''}
                        subtitle={pending?.subtitle}
                        onConfirm={confirmPin}
                        onCancel={() => { setPending(null); setPinError(''); }}
                        error={pinError}
                        loading={pinLoading}
                    />
                </div>,
                document.body
            )}

            {toast && createPortal(
                <div className={clsx('fixed bottom-6 left-1/2 -translate-x-1/2 z-[9500] px-4 py-2 rounded-xl shadow-xl text-sm font-medium',
                    toast.error ? 'bg-red-600 text-white' : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900')}>
                    {toast.text}
                </div>,
                document.body
            )}
        </div>
    );
};

export default CamerasView;
