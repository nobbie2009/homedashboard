import React from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { MapContainer, TileLayer, CircleMarker, Circle, Marker, Rectangle, Popup, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RefreshCw, Radiation, Plane, Newspaper, ShieldAlert, Shield, Video, Activity, AlertTriangle, ExternalLink, Zap, Waves, Globe2, Bug, ListChecks, ArrowUp, ArrowDown, ArrowRight, ScanEye } from 'lucide-react';
import { useFrigate, LABELS_DE } from '../../hooks/useFrigate';
import { useLage, LEVEL_STYLES, LageIndicator } from '../../hooks/useLage';
import { useGuardian, GUARDIAN_STYLES } from '../../hooks/useGuardian';
import { getApiUrl, fetchWithTimeout } from '../../utils/api';
import { useSecurity } from '../../contexts/SecurityContext';

// ---------------------------------------------------------------------------
// Daten
// ---------------------------------------------------------------------------

type AirCat = 'doomsday' | 'vip' | 'airlift' | 'watched' | 'other';

interface Aircraft {
    hex: string | null; cs: string | null; reg: string | null; type: string | null; desc: string | null;
    lat: number; lon: number; alt: number | null; gs: number | null; track: number | null;
    squawk: string | null; emergency: boolean; cat: AirCat;
}
interface Box { minLat: number; maxLat: number; minLon: number; maxLon: number }
interface Station { id: string; name: string; value: number; lat: number; lon: number }
interface NewsItem { id: string; title: string; topline: string; firstSentence: string; date: number; breaking: boolean; url: string | null }

interface Pegel { id: string; name: string; water: string; distanceKm: number | null; value: number; unit: string; trend: number | null; ts: number | null; state: string; hsw: boolean }
interface Quake { id: string; mag: number; place: string; time: number | null; depthKm: number | null; lat: number; lon: number; alert: string | null; tsunami: boolean; url: string | null; distanceKm: number | null }
interface Gdacs { id: string; type: string; typeLabel: string; name: string; country: string; level: 'green' | 'orange' | 'red'; from: number | null; severity: string | null; lat: number; lon: number; url: string | null }
interface CyberItem { title: string; severity: string | null; isNew: boolean; date: number | null; url: string | null }

interface BoardData {
    location: { lat: number; lon: number };
    grid?: { at: number; hz?: number; source?: string; state?: 'normal' | 'warn' | 'critical' | 'unknown'; history?: [number, number][]; error?: string } | null;
    pegel?: { at: number; stations?: Pegel[]; error?: string } | null;
    quakes?: { at: number; list?: Quake[]; error?: string } | null;
    gdacs?: { at: number; list?: Gdacs[]; error?: string } | null;
    cyber?: { at: number; last24h?: number; kritisch?: number; hoch?: number; top?: CyberItem[]; error?: string } | null;
    radiation: { at: number; stations: Station[]; warn: number; alarm: number; radiusKm: number; error?: string } | null;
    aircraft: { at: number; list: Aircraft[]; total: number; eastBox: Box; bbox: Box; error?: string } | null;
    news: { at: number; items: NewsItem[]; error?: string } | null;
    wikiSeries: Record<string, number[]> | null;
}

const BOARD_POLL_MS = 60_000;

function useLageBoard() {
    const { deviceId } = useSecurity();
    const [data, setData] = React.useState<BoardData | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const load = React.useCallback(async () => {
        if (!deviceId) return;
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/lage/board`, { headers: { 'x-device-id': deviceId } }, 90_000);
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
            setData(body);
            setError(null);
        } catch (e) {
            setError((e as Error).message);
        }
    }, [deviceId]);
    React.useEffect(() => {
        load();
        const t = setInterval(load, BOARD_POLL_MS);
        return () => clearInterval(t);
    }, [load]);
    return { data, error, reload: load };
}

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------

const TILE_BASE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
const TILE_REF = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}';

const clock = (ts?: number | null) => ts ? new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '--:--';
const stamp = (ts?: number | null) => ts ? new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–';
const ago = (ts?: number | null) => {
    if (!ts) return '–';
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'jetzt';
    if (m < 60) return `vor ${m} min`;
    const h = Math.round(m / 60);
    return h < 48 ? `vor ${h} h` : `vor ${Math.round(h / 24)} d`;
};
const num = (n: number, d = 2) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Farbskala Ortsdosisleistung: natürlicher Untergrund liegt bei 0,05–0,18 µSv/h. */
function doseColor(v: number, warn: number, alarm: number) {
    if (v >= alarm) return '#e879f9';
    if (v >= warn) return '#ef4444';
    if (v >= 0.2) return '#f97316';
    if (v >= 0.15) return '#facc15';
    if (v >= 0.1) return '#22d3ee';
    return '#0ea5e9';
}

const AIR_CATS: Record<AirCat, { label: string; color: string; size: number }> = {
    doomsday: { label: 'E-4B / E-6B', color: '#e879f9', size: 30 },
    vip: { label: 'Flugbereitschaft', color: '#facc15', size: 26 },
    airlift: { label: 'A400M / C-130J', color: '#fb923c', size: 24 },
    watched: { label: 'AWACS / Tanker / Aufklärer', color: '#f43f5e', size: 24 },
    other: { label: 'Sonstige Militär', color: '#22d3ee', size: 16 },
};

const GDACS_COLORS = { red: '#ef4444', orange: '#f97316', green: '#22c55e' };
const SEV_COLORS: Record<string, string> = { kritisch: '#e879f9', hoch: '#ef4444', mittel: '#facc15', niedrig: '#22d3ee' };
const PEGEL_STATE: Record<string, { label: string; color: string }> = {
    high: { label: 'HOCH', color: '#ef4444' }, normal: { label: 'NORMAL', color: '#22c55e' }, low: { label: 'NIEDRIG', color: '#facc15' },
};
const GRID_STATE = { normal: { label: 'STABIL', color: '#22c55e' }, warn: { label: 'ABWEICHUNG', color: '#facc15' }, critical: { label: 'KRITISCH', color: '#ef4444' }, unknown: { label: 'KEINE DATEN', color: '#64748b' } };

/** Zeigerinstrument 49,8 … 50,2 Hz */
const GridGauge: React.FC<{ hz: number | null; color: string }> = ({ hz, color }) => {
    const clamp = hz === null ? 50 : Math.max(49.8, Math.min(50.2, hz));
    const angle = ((clamp - 50) / 0.2) * 70; // ±70°
    return (
        <svg viewBox="0 0 120 70" className="w-full h-20">
            <path d="M15 62 A45 45 0 0 1 105 62" fill="none" stroke="#0e3a47" strokeWidth="8" />
            <path d="M44.6 19.7 A45 45 0 0 1 75.4 19.7" fill="none" stroke="#22c55e" strokeWidth="8" opacity="0.7" />
            <path d="M30 28 A45 45 0 0 1 44.6 19.7 M75.4 19.7 A45 45 0 0 1 90 28" fill="none" stroke="#facc15" strokeWidth="8" opacity="0.6" />
            <path d="M15 62 A45 45 0 0 1 30 28 M90 28 A45 45 0 0 1 105 62" fill="none" stroke="#ef4444" strokeWidth="8" opacity="0.55" />
            <g transform={`rotate(${angle} 60 62)`}>
                <line x1="60" y1="62" x2="60" y2="20" stroke={color} strokeWidth="2.5" style={{ filter: `drop-shadow(0 0 3px ${color})` }} />
            </g>
            <circle cx="60" cy="62" r="4" fill={color} />
            <text x="12" y="70" fontSize="7" fill="#67e8f9" opacity="0.6">49,8</text>
            <text x="54" y="12" fontSize="7" fill="#67e8f9" opacity="0.6">50,0</text>
            <text x="96" y="70" fontSize="7" fill="#67e8f9" opacity="0.6">50,2</text>
        </svg>
    );
};

const iconCache = new Map<string, L.DivIcon>();
function airIcon(a: Aircraft) {
    const st = AIR_CATS[a.cat];
    const color = a.emergency ? '#ff0033' : st.color;
    const rot = Math.round((a.track ?? 0) / 5) * 5;
    const key = `${a.cat}|${rot}|${a.emergency}`;
    let icon = iconCache.get(key);
    if (!icon) {
        const s = st.size;
        icon = L.divIcon({
            className: '',
            html: `<svg viewBox="0 0 24 24" width="${s}" height="${s}" style="transform:rotate(${rot}deg);filter:drop-shadow(0 0 4px ${color}) drop-shadow(0 0 1px #000)">
                <path fill="${color}" fill-opacity="${a.cat === 'other' ? 0.75 : 1}" d="M12 2 L14 9 L22 13 L22 15 L14 13.5 L13.2 19.5 L16 21.5 L16 22.5 L12 21.5 L8 22.5 L8 21.5 L10.8 19.5 L10 13.5 L2 15 L2 13 L10 9 Z"/></svg>`,
            iconSize: [s, s],
            iconAnchor: [s / 2, s / 2],
        });
        iconCache.set(key, icon);
    }
    return icon;
}

const HOME_ICON = L.divIcon({
    className: '',
    html: `<div style="width:12px;height:12px;border-radius:50%;background:#22d3ee;box-shadow:0 0 0 3px rgba(34,211,238,.3),0 0 14px #22d3ee"></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
});

const Panel: React.FC<{ title: string; icon?: React.ElementType; right?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ title, icon: Icon, right, className, children }) => (
    <section className={clsx('hud-panel p-3 flex flex-col min-h-0', className)}>
        <div className="flex items-center gap-2 mb-2">
            {Icon && <Icon className="w-4 h-4 text-cyan-300" />}
            <h2 className="hud-title">{title}</h2>
            <div className="ml-auto hud-mono text-[10px] text-cyan-200/60">{right}</div>
        </div>
        {children}
    </section>
);

const Bar: React.FC<{ value: number; max: number; color: string }> = ({ value, max, color }) => (
    <div className="h-1.5 rounded bg-cyan-950/80 overflow-hidden">
        <div className="h-full rounded" style={{ width: `${Math.max(2, Math.min(100, (value / max) * 100))}%`, background: color, boxShadow: `0 0 8px ${color}` }} />
    </div>
);

const Spark: React.FC<{ series: number[]; color: string }> = ({ series, color }) => {
    if (series.length < 2) return null;
    const s = series.slice(-30);
    const max = Math.max(...s);
    const min = Math.min(...s);
    const range = max - min || 1;
    const pts = s.map((v, i) => `${(i / (s.length - 1)) * 100},${19 - ((v - min) / range) * 18}`).join(' ');
    return (
        <svg viewBox="0 0 100 20" className="w-20 h-5 flex-shrink-0" preserveAspectRatio="none">
            <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
    );
};

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

/**
 * Lage-Board („DEFCON-Board“): Stufe, Indikatoren, Strahlungskarte (ODL),
 * Militärflugzeuge über Europa, Eilmeldungen und amtliche Warnungen.
 */
export const LageBoardView: React.FC = () => {
    const { snapshot, refresh } = useLage();
    const { snapshot: guardian } = useGuardian();
    const { data, error, reload } = useLageBoard();
    const [busy, setBusy] = React.useState(false);
    const [now, setNow] = React.useState(Date.now());
    const [airFilter, setAirFilter] = React.useState<'all' | 'watch'>('all');
    const { data: frigate } = useFrigate(20);
    const lastPerson = (frigate?.events || []).find(e => e.label === 'person');
    const detLastHour = (frigate?.events || []).filter(e => e.start && Date.now() - e.start < 3600000);

    React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

    const level = snapshot?.level;
    const lst = level ? LEVEL_STYLES[level] : null;
    const accent = lst?.hex || '#22d3ee';
    const gLevel = guardian?.level ?? null;
    const gst = gLevel !== null ? GUARDIAN_STYLES[gLevel] : null;
    const thr = snapshot?.calc?.thresholds || {};

    const rad = data?.radiation;
    const radStats = React.useMemo(() => {
        if (!rad?.stations?.length) return null;
        const vals = rad.stations.map(s => s.value).sort((a, b) => a - b);
        const max = rad.stations.reduce((m, s) => (s.value > m.value ? s : m), rad.stations[0]);
        return { median: vals[Math.floor(vals.length / 2)], max, count: vals.length, over: vals.filter(v => v >= rad.warn).length };
    }, [rad]);

    const air = data?.aircraft;
    const airCounts = React.useMemo(() => {
        const c: Record<AirCat, number> = { doomsday: 0, vip: 0, airlift: 0, watched: 0, other: 0 };
        for (const a of air?.list || []) c[a.cat]++;
        return c;
    }, [air]);
    const planes = (air?.list || []).filter(a => airFilter === 'all' || a.cat !== 'other');
    const emergencies = (air?.list || []).filter(a => a.emergency);

    const news = data?.news?.items || [];
    const breaking = news.filter(n => n.breaking);
    const tickerItems = (breaking.length ? breaking : news.slice(0, 8));

    const indicators = Object.values(snapshot?.indicators || {}) as LageIndicator[];
    const hits = indicators.flatMap(i => i.events.map(e => ({ ...e, ind: i.label }))).sort((a, b) => b.ts - a.ts).slice(0, 8);

    const wikiArts = snapshot?.indicators?.suchinteresse?.articles || [];

    const doRefresh = async () => {
        setBusy(true);
        try { await Promise.all([refresh(), reload()]); } finally { setBusy(false); }
    };

    return (
        <div className="hud min-h-full p-3 flex flex-col gap-3 hud-mono" style={{ ['--hud' as string]: '#22d3ee' }}>
            {/* Kopfzeile */}
            <header className="flex items-center gap-3">
                <div className="hud-radar flex-shrink-0" />
                <div>
                    <div className="hud-title">Lagezentrum · Inoffizieller Lage-Index</div>
                    <div className="text-xs text-cyan-200/60">
                        Stand {stamp(snapshot?.updatedAt)} · Daten {ago(data?.aircraft?.at)}
                    </div>
                </div>
                <div className="ml-auto flex items-center gap-2">
                    <span className="text-2xl font-bold text-cyan-200 hud-glow tabular-nums">{new Date(now).toLocaleTimeString('de-DE')}</span>
                    <Link to="/notfall" className={clsx('hud-btn px-3 py-2 text-xs flex items-center gap-1.5', level !== undefined && level <= 2 && 'border-red-500 text-red-200 hud-blink')}>
                        <ListChecks className="w-4 h-4" />Checklisten
                    </Link>
                    <Link to="/cameras" className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5"><Video className="w-4 h-4" />Kameras</Link>
                    <button onClick={doRefresh} className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5" title="Alle Quellen neu abrufen">
                        <RefreshCw className={clsx('w-4 h-4', busy && 'animate-spin')} />Scan
                    </button>
                </div>
            </header>

            {/* Eilmeldungs-Ticker */}
            <div className={clsx('hud-panel overflow-hidden flex items-stretch', breaking.length && 'border-red-500/60')}>
                <div className={clsx('px-3 flex items-center text-[11px] font-bold tracking-widest flex-shrink-0',
                    breaking.length ? 'bg-red-600 text-white' : 'bg-cyan-500/15 text-cyan-300')}>
                    {breaking.length ? <span className="hud-blink">● EILMELDUNG</span> : 'NACHRICHTEN'}
                </div>
                <div className="overflow-hidden flex-1 py-2">
                    {tickerItems.length ? (
                        <div className="hud-ticker text-sm">
                            {[0, 1].map(k => (
                                <span key={k} className="flex">
                                    {tickerItems.map(n => (
                                        <span key={`${k}-${n.id}`} className="px-6">
                                            <span className="text-cyan-400/70 mr-2">{clock(n.date)}</span>
                                            {n.topline && <span className={clsx('mr-2 font-bold', n.breaking ? 'text-red-400' : 'text-cyan-300')}>{n.topline}:</span>}
                                            <span className="text-cyan-50">{n.title}</span>
                                        </span>
                                    ))}
                                </span>
                            ))}
                        </div>
                    ) : <span className="px-4 text-sm text-cyan-200/50">Keine Meldungen geladen</span>}
                </div>
            </div>

            {/* Stufe */}
            <div className="grid grid-cols-12 gap-3">
                <section className="hud-panel col-span-12 lg:col-span-8 p-3" style={{ ['--hud' as string]: accent }}>
                    <div className="flex items-center gap-2 mb-2">
                        <ShieldAlert className="w-4 h-4" style={{ color: accent }} />
                        <h2 className="hud-title" style={{ color: accent }}>Lage-Stufe</h2>
                        <span className="ml-auto text-[10px] text-cyan-200/60">5 = normal · 1 = akut</span>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                        {[5, 4, 3, 2, 1].map(l => {
                            const st = LEVEL_STYLES[l];
                            const active = l === level;
                            return (
                                <div key={l}
                                    className={clsx('rounded-lg border px-2 py-3 text-center transition-all', active ? 'scale-[1.03]' : 'opacity-35')}
                                    style={{
                                        borderColor: st.hex,
                                        background: active ? `linear-gradient(180deg, ${st.hex}55, ${st.hex}15)` : 'transparent',
                                        boxShadow: active ? `0 0 24px ${st.hex}88, inset 0 0 18px ${st.hex}55` : undefined,
                                    }}
                                >
                                    <div className={clsx('text-5xl font-black leading-none', active && 'hud-glow')} style={{ color: st.hex }}>{l}</div>
                                    <div className="mt-1 text-[11px] tracking-widest uppercase" style={{ color: st.hex }}>
                                        {['', 'Akut', 'Angespannt', 'Erhöht', 'Auffällig', 'Normal'][l]}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                        <div className="text-cyan-100">
                            <span className="text-cyan-400/70">AUSLÖSER › </span>
                            {snapshot?.decisive ? `${snapshot.decisive.source}: ${snapshot.decisive.reason}` : (snapshot?.reasons?.[0] || 'keine Auffälligkeiten')}
                        </div>
                        <div className="text-cyan-100"><span className="text-cyan-400/70">SEIT › </span>{stamp(snapshot?.since)}</div>
                        <div className="md:col-span-2">
                            <div className="flex justify-between text-[10px] text-cyan-400/70 mb-1">
                                <span>INDIKATOR-SUMME {num(snapshot?.total ?? 0, 1)}</span>
                                <span>STUFE 3 AB {thr.level3Total ?? 5} · STUFE 2 AB {thr.level2Total ?? 9}</span>
                            </div>
                            <Bar value={snapshot?.total ?? 0} max={(thr.level2Total ?? 9) * 1.2} color={accent} />
                        </div>
                    </div>
                </section>

                <section className="hud-panel col-span-12 lg:col-span-4 p-3 flex flex-col gap-2" style={{ ['--hud' as string]: gst?.hex || '#22d3ee' }}>
                    <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4" style={{ color: gst?.hex }} />
                        <h2 className="hud-title" style={{ color: gst?.hex }}>Perimeter · Jarvis-Guardian</h2>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="text-5xl font-black hud-glow" style={{ color: gst?.hex || '#64748b' }}>{gLevel ?? '–'}</div>
                        <div className="min-w-0">
                            <div className="text-lg font-bold" style={{ color: gst?.hex }}>{gLevel !== null ? (guardian?.labels?.[String(gLevel)] || GUARDIAN_STYLES[gLevel].label) : 'keine Daten'}</div>
                            <div className="text-[11px] text-cyan-200/60">{guardian?.mode ? `Modus ${guardian.mode} · ` : ''}seit {stamp(guardian?.since)}</div>
                        </div>
                    </div>
                    <div className="flex gap-1">
                        {[0, 1, 2, 3, 4, 5].map(l => (
                            <div key={l} className={clsx('flex-1 h-2 rounded-sm', l > (gLevel ?? -1) && 'opacity-20')} style={{ background: GUARDIAN_STYLES[l].hex, boxShadow: l === gLevel ? `0 0 10px ${GUARDIAN_STYLES[l].hex}` : undefined }} />
                        ))}
                    </div>
                    {frigate?.enabled && (
                        <div className="text-[11px] text-cyan-100/80 flex items-center gap-1.5">
                            <ScanEye className="w-3.5 h-3.5 text-cyan-300" />
                            <span>{detLastHour.length} KI-Erkennung(en) in 1 h</span>
                            {lastPerson && <span className="text-rose-400">· Person {ago(lastPerson.start)}{lastPerson.active ? ' (aktiv)' : ''}</span>}
                            {!lastPerson && detLastHour[0] && <span>· {LABELS_DE[detLastHour[0].label] || detLastHour[0].label} {ago(detLastHour[0].start)}</span>}
                        </div>
                    )}
                    <Link to="/cameras" className="hud-btn mt-auto px-3 py-2 text-xs flex items-center justify-center gap-2">
                        <Video className="w-4 h-4" /> Kameraboard öffnen
                    </Link>
                </section>
            </div>

            {/* Karten */}
            <div className="grid grid-cols-12 gap-3">
                <Panel className="col-span-12 xl:col-span-6" title="ODL-Messnetz · µSv/h" icon={Radiation}
                    right={rad ? `${radStats?.count ?? 0} SONDEN · ${ago(rad.at)}` : 'lädt …'}>
                    <div className="relative h-[420px] rounded overflow-hidden hud-map">
                        <MapContainer center={[51.2, 10.4]} zoom={6} zoomControl={false} attributionControl={false} className="w-full h-full" preferCanvas>
                            <TileLayer url={TILE_BASE} maxZoom={12} />
                            <TileLayer url={TILE_REF} maxZoom={12} />
                            {data?.location && (
                                <>
                                    <Circle center={[data.location.lat, data.location.lon]} radius={(rad?.radiusKm ?? 100) * 1000}
                                        pathOptions={{ color: '#22d3ee', weight: 1, dashArray: '4 6', fillOpacity: 0.03 }} />
                                    <Marker position={[data.location.lat, data.location.lon]} icon={HOME_ICON} />
                                </>
                            )}
                            {(rad?.stations || []).map(s => {
                                const c = doseColor(s.value, rad!.warn, rad!.alarm);
                                return (
                                    <CircleMarker key={s.id} center={[s.lat, s.lon]} radius={s.value >= 0.2 ? 6 : 3.5}
                                        pathOptions={{ color: c, fillColor: c, fillOpacity: 0.85, weight: s.value >= rad!.warn ? 2 : 0 }}>
                                        <Tooltip>{s.name}: {num(s.value, 3)} µSv/h</Tooltip>
                                    </CircleMarker>
                                );
                            })}
                        </MapContainer>
                        <div className="absolute left-2 bottom-2 z-[500] hud-panel px-2 py-1.5 text-[10px] space-y-0.5">
                            {[['< 0,10', '#0ea5e9'], ['0,10–0,15', '#22d3ee'], ['0,15–0,20', '#facc15'], [`0,20–${num(rad?.warn ?? 0.3)}`, '#f97316'], [`≥ ${num(rad?.warn ?? 0.3)} Warnung`, '#ef4444'], [`≥ ${num(rad?.alarm ?? 0.8)} Alarm`, '#e879f9']].map(([l, c]) => (
                                <div key={l} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 6px ${c}` }} />{l}</div>
                            ))}
                        </div>
                        {radStats && (
                            <div className="absolute right-2 top-2 z-[500] hud-panel px-3 py-2 text-[11px] text-right">
                                <div className="text-cyan-400/70">MEDIAN DE</div>
                                <div className="text-lg font-bold text-cyan-200 hud-glow">{num(radStats.median, 3)}</div>
                                <div className="text-cyan-400/70 mt-1">MAX</div>
                                <div className="font-bold" style={{ color: doseColor(radStats.max.value, rad!.warn, rad!.alarm) }}>{num(radStats.max.value, 3)}</div>
                                <div className="text-cyan-200/60 max-w-[140px] truncate">{radStats.max.name}</div>
                                {snapshot?.official?.radiation?.max && (
                                    <>
                                        <div className="text-cyan-400/70 mt-1">UMKREIS MAX</div>
                                        <div className="font-bold text-cyan-100">{num(snapshot.official.radiation.max.value, 3)}</div>
                                    </>
                                )}
                                <div className={clsx('mt-1 font-bold', radStats.over ? 'text-red-400 hud-blink' : 'text-emerald-400')}>
                                    {radStats.over ? `${radStats.over} ÜBER WARNWERT` : 'ALLE IM NORMALBEREICH'}
                                </div>
                            </div>
                        )}
                    </div>
                </Panel>

                <Panel className="col-span-12 xl:col-span-6" title="Militärluftlage Europa · ADS-B" icon={Plane}
                    right={air ? `${air.list?.length ?? 0} IN DER LUFT · ${ago(air.at)}` : 'lädt …'}>
                    <div className="relative h-[420px] rounded overflow-hidden hud-map">
                        <MapContainer center={[51, 14]} zoom={4} zoomControl={false} attributionControl={false} className="w-full h-full">
                            <TileLayer url={TILE_BASE} maxZoom={10} />
                            <TileLayer url={TILE_REF} maxZoom={10} />
                            {air?.eastBox && (
                                <Rectangle bounds={[[air.eastBox.minLat, air.eastBox.minLon], [air.eastBox.maxLat, air.eastBox.maxLon]]}
                                    pathOptions={{ color: '#f43f5e', weight: 1, dashArray: '6 6', fillOpacity: 0.04 }}>
                                    <Tooltip sticky>NATO-Ostflanke</Tooltip>
                                </Rectangle>
                            )}
                            {data?.location && <Marker position={[data.location.lat, data.location.lon]} icon={HOME_ICON} />}
                            {planes.map((a, i) => (
                                <Marker key={a.hex || i} position={[a.lat, a.lon]} icon={airIcon(a)} zIndexOffset={a.cat === 'other' ? 0 : 500}>
                                    <Popup>
                                        <div style={{ color: AIR_CATS[a.cat].color, fontWeight: 700 }}>{a.cs || a.reg || a.hex}</div>
                                        <div>{AIR_CATS[a.cat].label}</div>
                                        <div>{a.type}{a.desc ? ` · ${a.desc}` : ''}</div>
                                        {a.reg && <div>Kennz. {a.reg}</div>}
                                        <div>FL {a.alt !== null ? Math.round(a.alt / 100) : '–'} · {a.gs ?? '–'} kt · {a.track ?? '–'}°</div>
                                        {a.squawk && <div style={{ color: a.emergency ? '#ff0033' : undefined }}>Squawk {a.squawk}{a.emergency ? ' NOTFALL' : ''}</div>}
                                        {a.hex && <a href={`https://globe.adsb.lol/?icao=${a.hex}`} target="_blank" rel="noreferrer" style={{ color: '#22d3ee' }}>Track ansehen ›</a>}
                                    </Popup>
                                </Marker>
                            ))}
                        </MapContainer>
                        <div className="absolute left-2 bottom-2 z-[500] hud-panel px-2 py-1.5 text-[10px] space-y-0.5">
                            {(Object.keys(AIR_CATS) as AirCat[]).map(k => (
                                <div key={k} className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm" style={{ background: AIR_CATS[k].color, boxShadow: `0 0 6px ${AIR_CATS[k].color}` }} />
                                    <span className="flex-1">{AIR_CATS[k].label}</span>
                                    <span className="font-bold ml-2 tabular-nums">{airCounts[k]}</span>
                                </div>
                            ))}
                        </div>
                        <div className="absolute right-2 top-2 z-[500] flex flex-col items-end gap-1.5">
                            <div className="flex gap-1">
                                <button onClick={() => setAirFilter('all')} className={clsx('hud-btn px-2 py-1 text-[10px]', airFilter === 'all' && 'bg-cyan-500/30')}>Alle</button>
                                <button onClick={() => setAirFilter('watch')} className={clsx('hud-btn px-2 py-1 text-[10px]', airFilter === 'watch' && 'bg-cyan-500/30')}>Nur relevante</button>
                            </div>
                            {emergencies.length > 0 && (
                                <div className="hud-panel px-2 py-1 text-[11px] text-red-400 font-bold hud-blink">
                                    <AlertTriangle className="inline w-3.5 h-3.5 mr-1" />{emergencies.length}× NOTFALL-SQUAWK
                                </div>
                            )}
                            {airCounts.doomsday > 0 && (
                                <div className="hud-panel px-2 py-1 text-[11px] text-fuchsia-400 font-bold hud-blink">E-4B/E-6B ÜBER EUROPA</div>
                            )}
                        </div>
                    </div>
                </Panel>
            </div>

            {/* Infrastruktur · Umwelt · Welt */}
            <div className="grid grid-cols-12 gap-3">
                <Panel className="col-span-12 xl:col-span-6" title="Weltlage · Erdbeben & Katastrophen" icon={Globe2}
                    right={`${data?.quakes?.list?.length ?? 0} BEBEN ≥ M · ${data?.gdacs?.list?.length ?? 0} GDACS`}>
                    <div className="relative h-[360px] rounded overflow-hidden hud-map">
                        <MapContainer center={[25, 15]} zoom={2} minZoom={1} zoomControl={false} attributionControl={false} className="w-full h-full" worldCopyJump>
                            <TileLayer url={TILE_BASE} maxZoom={8} />
                            {(data?.gdacs?.list || []).map(e => (
                                <CircleMarker key={e.id} center={[e.lat, e.lon]} radius={e.level === 'red' ? 11 : e.level === 'orange' ? 8 : 5}
                                    pathOptions={{ color: GDACS_COLORS[e.level], fillColor: GDACS_COLORS[e.level], fillOpacity: 0.25, weight: 2, dashArray: '3 3' }}>
                                    <Popup>
                                        <div style={{ color: GDACS_COLORS[e.level], fontWeight: 700 }}>{e.typeLabel} · {e.level.toUpperCase()}</div>
                                        <div>{e.name}{e.country ? ` (${e.country})` : ''}</div>
                                        {e.severity && <div>{e.severity}</div>}
                                        {e.from && <div>seit {stamp(e.from)}</div>}
                                        {e.url && <a href={e.url} target="_blank" rel="noreferrer" style={{ color: '#22d3ee' }}>GDACS-Bericht ›</a>}
                                    </Popup>
                                </CircleMarker>
                            ))}
                            {(data?.quakes?.list || []).map(q => {
                                const c = q.mag >= 7 ? '#e879f9' : q.mag >= 6 ? '#ef4444' : q.mag >= 5 ? '#f97316' : '#facc15';
                                return (
                                    <CircleMarker key={q.id} center={[q.lat, q.lon]} radius={Math.max(3, (q.mag - 3.5) * 3.2)}
                                        pathOptions={{ color: c, fillColor: c, fillOpacity: 0.55, weight: q.tsunami ? 3 : 1 }}>
                                        <Popup>
                                            <div style={{ color: c, fontWeight: 700 }}>M {num(q.mag, 1)}{q.tsunami ? ' · TSUNAMI-HINWEIS' : ''}</div>
                                            <div>{q.place}</div>
                                            <div>{stamp(q.time)} · Tiefe {q.depthKm !== null ? Math.round(q.depthKm) : '–'} km</div>
                                            {q.distanceKm !== null && <div>{q.distanceKm.toLocaleString('de-DE')} km entfernt</div>}
                                            {q.url && <a href={q.url} target="_blank" rel="noreferrer" style={{ color: '#22d3ee' }}>USGS ›</a>}
                                        </Popup>
                                    </CircleMarker>
                                );
                            })}
                            {data?.location && <Marker position={[data.location.lat, data.location.lon]} icon={HOME_ICON} />}
                        </MapContainer>
                        <div className="absolute left-2 bottom-2 z-[500] hud-panel px-2 py-1.5 text-[10px] space-y-0.5 max-w-[60%]">
                            {(data?.quakes?.list || []).slice(0, 3).map(q => (
                                <div key={q.id} className="truncate"><span className="font-bold text-amber-300">M{num(q.mag, 1)}</span> {q.place} <span className="text-cyan-400/60">{ago(q.time)}</span></div>
                            ))}
                            {(data?.gdacs?.list || []).filter(e => e.level !== 'green').slice(0, 3).map(e => (
                                <div key={e.id} className="truncate"><span className="font-bold" style={{ color: GDACS_COLORS[e.level] }}>{e.typeLabel}</span> {e.name} {e.country}</div>
                            ))}
                            {!data?.quakes?.list?.length && !data?.gdacs?.list?.length && <div className="text-cyan-200/50">{data?.quakes?.error || data?.gdacs?.error || 'keine Daten'}</div>}
                        </div>
                    </div>
                </Panel>

                <div className="col-span-12 xl:col-span-6 grid grid-cols-2 gap-3">
                    <Panel title="Stromnetz · Frequenz" icon={Zap} right={data?.grid?.source ? `${data.grid.source.split(' ')[0].toUpperCase()} · ${ago(data.grid.at)}` : data?.grid?.at ? ago(data.grid.at) : ''}>
                        {(() => {
                            const g = data?.grid;
                            const st = GRID_STATE[g?.state || 'unknown'];
                            return (
                                <div className="flex flex-col items-center">
                                    <GridGauge hz={g?.hz ?? null} color={st.color} />
                                    <div className="text-3xl font-black hud-glow tabular-nums" style={{ color: st.color }}>
                                        {g?.hz !== undefined ? num(g.hz, 3) : '––,–––'}<span className="text-sm ml-1">Hz</span>
                                    </div>
                                    <div className={clsx('text-[11px] font-bold tracking-widest', g?.state === 'critical' && 'hud-blink')} style={{ color: st.color }}>{st.label}</div>
                                    {g?.history && g.history.length > 2 && <Spark series={g.history.map(h => h[1])} color={st.color} />}
                                    {g?.error && <div className="text-[10px] text-amber-300 mt-1 text-center break-words max-w-full">{g.hz !== undefined ? 'Letzter Wert – Abruf gestört: ' : ''}{g.error}</div>}
                                </div>
                            );
                        })()}
                    </Panel>

                    <Panel title="Cyberlage · CERT-Bund" icon={Bug} right={data?.cyber?.at ? ago(data.cyber.at) : ''}>
                        {data?.cyber?.top ? (
                            <>
                                <div className="grid grid-cols-3 gap-1 text-center mb-2">
                                    <div><div className="text-2xl font-black hud-glow" style={{ color: SEV_COLORS.kritisch }}>{data.cyber.kritisch ?? 0}</div><div className="text-[9px] text-cyan-300/70">KRITISCH 24H</div></div>
                                    <div><div className="text-2xl font-black hud-glow" style={{ color: SEV_COLORS.hoch }}>{data.cyber.hoch ?? 0}</div><div className="text-[9px] text-cyan-300/70">HOCH 24H</div></div>
                                    <div><div className="text-2xl font-black text-cyan-200">{data.cyber.last24h ?? 0}</div><div className="text-[9px] text-cyan-300/70">GESAMT 24H</div></div>
                                </div>
                                <div className="space-y-1 overflow-y-auto max-h-[150px]">
                                    {data.cyber.top.slice(0, 6).map((c, i) => (
                                        <a key={i} href={c.url || undefined} target="_blank" rel="noreferrer" className="flex gap-1.5 text-[10px] leading-tight hover:text-cyan-200">
                                            <span className="w-12 flex-shrink-0 font-bold uppercase" style={{ color: SEV_COLORS[c.severity || ''] || '#94a3b8' }}>{c.severity || '–'}</span>
                                            <span className="text-cyan-50/90 line-clamp-2">{c.title}</span>
                                        </a>
                                    ))}
                                </div>
                            </>
                        ) : <div className="text-xs text-cyan-200/50">{data?.cyber?.error || 'lädt …'}</div>}
                    </Panel>

                    <Panel className="col-span-2" title="Pegelstände · PEGELONLINE" icon={Waves}
                        right={data?.pegel?.stations ? `${data.pegel.stations.filter(p => p.state === 'high').length} ÜBER MHW` : ''}>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1">
                            {(data?.pegel?.stations || []).slice(0, 10).map(p => {
                                const st = PEGEL_STATE[p.state] || { label: p.state.toUpperCase(), color: '#64748b' };
                                const Trend = p.trend === 1 ? ArrowUp : p.trend === -1 ? ArrowDown : ArrowRight;
                                return (
                                    <div key={p.id} className="flex items-center gap-2 text-[11px]">
                                        <span className="flex-1 min-w-0 truncate"><span className="text-cyan-100">{p.name}</span> <span className="text-cyan-400/60">{p.water}{p.distanceKm !== null ? ` · ${p.distanceKm} km` : ''}</span></span>
                                        <span className="tabular-nums font-bold text-cyan-50">{p.value.toLocaleString('de-DE')} {p.unit}</span>
                                        <Trend className="w-3 h-3" style={{ color: p.trend === 1 ? '#f97316' : '#67e8f9' }} />
                                        <span className="w-14 text-right text-[9px] font-bold" style={{ color: p.hsw ? '#ef4444' : st.color }}>{p.hsw ? 'HSW' : st.label}</span>
                                    </div>
                                );
                            })}
                            {!data?.pegel?.stations?.length && <div className="text-xs text-cyan-200/50">{data?.pegel?.error || 'keine Pegel im Umkreis'}</div>}
                        </div>
                    </Panel>
                </div>
            </div>

            {/* Indikatoren · Nachrichten · Warnungen */}
            <div className="grid grid-cols-12 gap-3">
                <Panel className="col-span-12 lg:col-span-4" title="Indikatoren" icon={Activity} right={`${snapshot?.activeGroups?.length ?? 0} GRUPPEN AKTIV`}>
                    <div className="space-y-3">
                        {Object.values(snapshot?.groups || {}).map(g => (
                            <div key={g.id}>
                                <div className="flex items-center justify-between text-xs mb-1">
                                    <span className={clsx('font-bold tracking-wider uppercase', g.active ? 'text-amber-300' : 'text-cyan-200')}>{g.label}</span>
                                    <span className="text-cyan-400/70">{num(g.points, 1)} / {thr.groupCap ?? 6} · ×{num(g.weight, 1)}</span>
                                </div>
                                <Bar value={g.points} max={thr.groupCap ?? 6} color={g.active ? '#fbbf24' : '#22d3ee'} />
                                <div className="mt-1.5 space-y-1">
                                    {g.indicators.map(id => {
                                        const ind = snapshot?.indicators?.[id];
                                        if (!ind) return null;
                                        const c = ind.points >= 2 ? '#f97316' : ind.points >= 1 ? '#facc15' : '#22d3ee';
                                        return (
                                            <div key={id} className="flex items-center gap-2 text-[11px]" title={ind.detail}>
                                                <span className="w-28 truncate text-cyan-100/80">{ind.label}</span>
                                                <div className="flex-1"><Bar value={ind.points} max={3} color={c} /></div>
                                                <span className="w-7 text-right tabular-nums" style={{ color: c }}>{num(ind.points, 1)}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                        {!snapshot?.groups && <div className="text-xs text-cyan-200/50">Keine Daten</div>}
                    </div>
                </Panel>

                <Panel className="col-span-12 lg:col-span-5" title="Meldungslage" icon={Newspaper} right={data?.news ? `TAGESSCHAU · ${ago(data.news.at)}` : ''}>
                    {hits.length > 0 && (
                        <div className="mb-2 pb-2 border-b border-cyan-500/20 space-y-1">
                            <div className="text-[10px] text-amber-300 tracking-widest">TREFFER IM INDEX</div>
                            {hits.map((e, i) => (
                                <a key={i} href={e.url || undefined} target="_blank" rel="noreferrer" className="flex gap-2 text-xs hover:text-cyan-200">
                                    <span className="text-cyan-400/70 w-11 flex-shrink-0">{clock(e.ts)}</span>
                                    <span className="text-amber-300/90 w-20 flex-shrink-0 truncate">{e.ind}</span>
                                    <span className="truncate text-cyan-50">{e.title}</span>
                                </a>
                            ))}
                        </div>
                    )}
                    <div className="overflow-y-auto max-h-[300px] space-y-1.5 pr-1">
                        {news.slice(0, 25).map(n => (
                            <a key={n.id} href={n.url || undefined} target="_blank" rel="noreferrer"
                                className={clsx('block rounded px-2 py-1 text-xs border-l-2', n.breaking ? 'border-red-500 bg-red-500/10' : 'border-cyan-500/30 hover:bg-cyan-500/5')}>
                                <div className="flex gap-2 text-[10px]">
                                    <span className="text-cyan-400/70">{clock(n.date)}</span>
                                    {n.breaking && <span className="text-red-400 font-bold hud-blink">EIL</span>}
                                    <span className="text-cyan-300/80 truncate">{n.topline}</span>
                                    {n.url && <ExternalLink className="w-3 h-3 ml-auto text-cyan-400/40 flex-shrink-0" />}
                                </div>
                                <div className="text-cyan-50">{n.title}</div>
                            </a>
                        ))}
                        {!news.length && <div className="text-xs text-cyan-200/50">{data?.news?.error || 'Keine Meldungen'}</div>}
                    </div>
                </Panel>

                <div className="col-span-12 lg:col-span-3 flex flex-col gap-3">
                    <Panel title="Amtliche Warnungen" icon={AlertTriangle} right="NINA / BBK">
                        <div className="space-y-1.5 text-xs">
                            {(snapshot?.official?.ninaLocal || []).map(w => (
                                <div key={w.id} className="rounded px-2 py-1 bg-orange-500/10 border-l-2 border-orange-400">
                                    <div className="text-[10px] text-orange-300">{w.provider} · LANDKREIS</div>
                                    <div className="text-cyan-50">{w.headline || w.title}</div>
                                </div>
                            ))}
                            {(snapshot?.official?.ninaNational || []).map(w => (
                                <div key={w.id} className="rounded px-2 py-1 bg-red-500/10 border-l-2 border-red-500">
                                    <div className="text-[10px] text-red-300">BUNDESWEIT</div>
                                    <div className="text-cyan-50">{w.title}</div>
                                </div>
                            ))}
                            {!snapshot?.official?.ninaLocal?.length && !snapshot?.official?.ninaNational?.length && (
                                <div className="text-emerald-400">KEINE ZIVILSCHUTZ-WARNUNGEN</div>
                            )}
                            {(snapshot?.official?.ninaLocalWeatherCount ?? 0) > 0 && (
                                <div className="text-cyan-200/60">+ {snapshot!.official!.ninaLocalWeatherCount} Wetterwarnung(en) im Landkreis</div>
                            )}
                            {snapshot?.official?.manual && (
                                <div className="text-amber-300">MANUELL: Stufe {snapshot.official.manual.level} · {snapshot.official.manual.note}</div>
                            )}
                            {snapshot?.official?.sitzungswoche !== undefined && snapshot?.official?.sitzungswoche !== null && (
                                <div className="text-cyan-200/60">Bundestag: {snapshot.official.sitzungswoche ? 'Sitzungswoche' : 'sitzungsfreie Woche'}</div>
                            )}
                        </div>
                    </Panel>

                    <Panel title="Suchinteresse" icon={Activity} right="WIKIPEDIA">
                        <div className="space-y-1">
                            {wikiArts.slice(0, 6).map(a => {
                                const c = a.z >= 3 ? '#f97316' : a.z >= 2 ? '#facc15' : '#22d3ee';
                                return (
                                    <div key={a.article} className="flex items-center gap-2 text-[11px]">
                                        <span className="flex-1 truncate text-cyan-100/80">{a.article.replace(/_/g, ' ')}</span>
                                        {data?.wikiSeries?.[a.article] && <Spark series={data.wikiSeries[a.article]} color={c} />}
                                        <span className="w-10 text-right tabular-nums" style={{ color: c }}>{a.z > 0 ? '+' : ''}{num(a.z, 1)}σ</span>
                                    </div>
                                );
                            })}
                            {!wikiArts.length && <div className="text-xs text-cyan-200/50">noch keine Daten</div>}
                        </div>
                    </Panel>
                </div>
            </div>

            {/* Quellen */}
            <footer className="hud-panel px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px]">
                <span className="hud-title">Sensoren</span>
                {Object.entries(snapshot?.sources || {}).map(([k, s]) => (
                    <span key={k} className="flex items-center gap-1.5" title={s.error || ''}>
                        <span className={clsx('w-2 h-2 rounded-full', s.ok ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-red-500 hud-blink')} />
                        <span className="uppercase text-cyan-200/80">{k}</span>
                        <span className="text-cyan-400/50">{ago(s.at)}</span>
                    </span>
                ))}
                {error && <span className="text-red-400">BOARD: {error}</span>}
            </footer>
        </div>
    );
};

export default LageBoardView;
