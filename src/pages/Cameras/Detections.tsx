import React from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { X, Play, ScanEye, User, Car, Dog, Cat, Bike, Package, CircleDot } from 'lucide-react';
import { FrigateEvent, FrigateData, frigateMediaUrl, LABELS_DE } from '../../hooks/useFrigate';
import { BoardCamera } from '../../hooks/useCameraBoard';

const LABEL_ICON: Record<string, React.ElementType> = {
    person: User, car: Car, truck: Car, bus: Car, motorcycle: Bike, bicycle: Bike, dog: Dog, cat: Cat, package: Package,
};
const LABEL_COLOR: Record<string, string> = { person: '#f43f5e', car: '#22d3ee', truck: '#22d3ee', dog: '#a3e635', cat: '#a3e635', package: '#facc15' };

export const labelDe = (l: string) => LABELS_DE[l] || l;
export const labelColor = (l: string) => LABEL_COLOR[l] || '#c084fc';

export const ago = (ts: number | null, now = Date.now()) => {
    if (!ts) return '–';
    const s = Math.round((now - ts) / 1000);
    if (s < 60) return `vor ${s}s`;
    const m = Math.round(s / 60);
    if (m < 60) return `vor ${m} min`;
    const h = Math.round(m / 60);
    return h < 48 ? `vor ${h} h` : `vor ${Math.round(h / 24)} d`;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '');

/** Gehört ein Frigate-Event zu dieser Board-Kamera? */
export function eventMatchesCam(ev: FrigateEvent, cam: BoardCamera) {
    return ev.entityId === cam.entityId || ev.entityId === cam.hdEntityId || !!cam.fallbacks?.includes(ev.entityId)
        || norm(ev.camera) === norm(cam.name)
        || cam.entityId.startsWith(`${ev.entityId}_`);
}

export const LabelIcon: React.FC<{ label: string; className?: string }> = ({ label, className }) => {
    const Icon = LABEL_ICON[label] || CircleDot;
    return <Icon className={className} style={{ color: labelColor(label) }} />;
};

/** Erkennung im Detail: Snapshot mit Markierung, Clip abspielbar. */
export const DetectionModal: React.FC<{ ev: FrigateEvent; camName: string; deviceId: string; onClose: () => void }> = ({ ev, camName, deviceId, onClose }) => {
    const [clip, setClip] = React.useState(false);
    React.useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return createPortal(
        <div className="fixed inset-0 z-[9200]" onClick={onClose}>
            <div className="hud hud-mono w-full h-full !rounded-none flex flex-col p-4 gap-3">
                <div className="flex items-center gap-3" onClick={e => e.stopPropagation()}>
                    <LabelIcon label={ev.label} className="w-6 h-6" />
                    <span className="hud-title text-base">Erkennung · {labelDe(ev.label)}{ev.subLabel ? ` · ${ev.subLabel}` : ''}</span>
                    {ev.active && <span className="text-red-400 text-xs font-bold hud-blink">● AKTIV</span>}
                    <span className="text-xs text-cyan-200/70">
                        {camName} · {ev.start ? new Date(ev.start).toLocaleString('de-DE') : ''}{ev.score !== null ? ` · ${ev.score}%` : ''}
                        {ev.zones.length ? ` · Zone ${ev.zones.join(', ')}` : ''}
                    </span>
                    <div className="ml-auto flex gap-2">
                        {ev.hasClip && (
                            <button className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5" onClick={() => setClip(c => !c)}>
                                <Play className="w-4 h-4" />{clip ? 'Bild' : 'Clip'}
                            </button>
                        )}
                        <button className="p-2 rounded-lg hover:bg-white/10 text-white" onClick={onClose} title="Schließen"><X className="w-7 h-7" /></button>
                    </div>
                </div>
                <div className="flex-1 min-h-0 flex items-center justify-center" onClick={e => e.stopPropagation()}>
                    {clip ? (
                        <video src={frigateMediaUrl(ev.id, 'clip', deviceId)} controls autoPlay playsInline className="w-full h-full" />
                    ) : (
                        <img src={frigateMediaUrl(ev.id, ev.hasSnapshot ? 'snapshot' : 'thumbnail', deviceId)} alt="" className="w-full h-full object-contain" />
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

/** Leiste mit den letzten KI-Erkennungen. */
export const DetectionStrip: React.FC<{
    data: FrigateData | null; cameras: BoardCamera[]; deviceId: string; onSelect: (ev: FrigateEvent) => void;
}> = ({ data, cameras, deviceId, onSelect }) => {
    const [filter, setFilter] = React.useState<string>('all');
    const [now, setNow] = React.useState(Date.now());
    React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);

    if (!data || data.enabled === false) return null;
    const labels = Array.from(new Set(data.events.map(e => e.label)));
    const events = data.events.filter(e => filter === 'all' || e.label === filter);
    const camName = (ev: FrigateEvent) => cameras.find(c => eventMatchesCam(ev, c))?.name || ev.camera;
    const lastHour = data.events.filter(e => e.start && now - e.start < 3600000);

    return (
        <section className="hud-panel p-3">
            <div className="flex items-center gap-2 mb-2">
                <ScanEye className="w-4 h-4 text-cyan-300" />
                <h3 className="hud-title">KI-Erkennungen · Frigate</h3>
                <span className="text-[10px] text-cyan-200/60">
                    {lastHour.length} in der letzten Stunde
                    {labels.map(l => ` · ${lastHour.filter(e => e.label === l).length} ${labelDe(l)}`).join('')}
                </span>
                <div className="ml-auto flex gap-1">
                    {['all', ...labels].map(l => (
                        <button key={l} onClick={() => setFilter(l)}
                            className={clsx('hud-btn px-2 py-0.5 text-[10px]', filter === l && 'bg-cyan-500/30 text-white')}>
                            {l === 'all' ? 'Alle' : labelDe(l)}
                        </button>
                    ))}
                </div>
            </div>
            {data.error && <div className="text-xs text-amber-300 mb-2">{data.error}</div>}
            <div className="flex gap-2 overflow-x-auto pb-1">
                {events.map(ev => (
                    <button key={ev.id} onClick={() => onSelect(ev)}
                        className={clsx('relative flex-shrink-0 w-44 rounded-md overflow-hidden border bg-black text-left active:scale-95 transition',
                            ev.active ? 'border-red-500 shadow-[0_0_14px_rgba(244,63,94,.6)]' : 'border-cyan-500/25 hover:border-cyan-400')}>
                        <img src={frigateMediaUrl(ev.id, 'thumbnail', deviceId)} alt="" loading="lazy" className="w-full h-24 object-cover" />
                        <div className="absolute top-1 left-1 flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold" style={{ color: labelColor(ev.label) }}>
                            <LabelIcon label={ev.label} className="w-3 h-3" />{labelDe(ev.label).toUpperCase()}
                            {ev.score !== null && <span className="text-white/70 font-normal">{ev.score}%</span>}
                        </div>
                        {ev.active && <span className="absolute top-1 right-1 text-[9px] font-bold text-red-400 hud-blink">● LIVE</span>}
                        <div className="px-1.5 py-1 text-[10px] leading-tight">
                            <div className="text-cyan-100 truncate">{camName(ev)}{ev.subLabel ? ` · ${ev.subLabel}` : ''}</div>
                            <div className="text-cyan-400/70">{ev.start ? new Date(ev.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : ''} · {ago(ev.start, now)}</div>
                        </div>
                    </button>
                ))}
                {!events.length && <div className="text-xs text-cyan-200/50 py-6 px-2">Keine Erkennungen</div>}
            </div>
        </section>
    );
};
