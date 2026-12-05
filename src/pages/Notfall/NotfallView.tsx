import React from 'react';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import {
    Radiation, Siren, Route, Home, Phone, Printer, RotateCcw, Check, MapPin, PawPrint, Users, ArrowLeft, AlertTriangle, Navigation, Package,
} from 'lucide-react';
import { useNotfall, NotfallList, CheckedMap, Shelter } from '../../hooks/useNotfall';
import { useLage } from '../../hooks/useLage';
import { useConfig } from '../../contexts/ConfigContext';
import { VorratView } from './VorratView';

const LIST_ICONS: Record<string, React.ElementType> = { abc: Radiation, krieg: Siren, ausweichen: Route };
const LIST_COLORS: Record<string, string> = { abc: '#facc15', krieg: '#ef4444', ausweichen: '#22d3ee' };

const time = (ts: number) => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const progress = (list: NotfallList, checked: CheckedMap) => {
    const ids = list.sections.flatMap(s => s.items.map(i => i.id));
    const done = ids.filter(id => checked[list.id]?.[id]).length;
    return { done, total: ids.length };
};

const ListView: React.FC<{
    list: NotfallList; checked: CheckedMap; color: string;
    onToggle: (item: string, v: boolean) => void;
}> = ({ list, checked, color, onToggle }) => {
    const done = checked[list.id] || {};
    return (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {list.sections.map(sec => {
                const n = sec.items.filter(i => done[i.id]).length;
                return (
                    <section key={sec.title} className="hud-panel p-3" style={{ ['--hud' as string]: color }}>
                        <div className="flex items-center gap-2 mb-2">
                            <h3 className="hud-title" style={{ color }}>{sec.title}</h3>
                            <span className="ml-auto text-xs text-cyan-200/60">{n}/{sec.items.length}</span>
                        </div>
                        <div className="space-y-1">
                            {sec.items.map(item => {
                                const c = done[item.id];
                                return (
                                    <button key={item.id} onClick={() => onToggle(item.id, !c)}
                                        className={clsx('w-full flex items-start gap-3 rounded-md px-2 py-2 text-left transition active:scale-[0.99]',
                                            c ? 'bg-emerald-500/10' : 'hover:bg-cyan-500/5')}>
                                        <span className={clsx('mt-0.5 w-6 h-6 rounded flex-shrink-0 flex items-center justify-center border-2',
                                            c ? 'bg-emerald-500 border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,.6)]' : 'border-cyan-500/50')}>
                                            {c && <Check className="w-4 h-4 text-white" strokeWidth={3} />}
                                        </span>
                                        <span className="min-w-0">
                                            <span className={clsx('block text-sm leading-snug', c ? 'text-cyan-100/50 line-through' : 'text-cyan-50')}>{item.text}</span>
                                            {item.note && <span className="block text-xs text-cyan-300/60 leading-snug mt-0.5">{item.note}</span>}
                                            {c && <span className="block text-xs text-emerald-400/80 mt-0.5">✓ {time(c.at)}{c.by ? ` · ${c.by}` : ''}</span>}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </div>
    );
};

const mapsLink = (address: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

const ShelterCard: React.FC<{ s: Shelter }> = ({ s }) => (
    <div className="hud-panel p-3 flex flex-col gap-1.5">
        <div className="flex items-start gap-2">
            <Home className="w-5 h-5 text-cyan-300 flex-shrink-0 mt-0.5" />
            <div className="min-w-0">
                <div className="font-bold text-cyan-50">{s.name}</div>
                {s.kind && <div className="text-xs uppercase tracking-widest text-cyan-400/70">{s.kind}</div>}
            </div>
        </div>
        {s.address && <div className="flex items-center gap-1.5 text-sm text-cyan-100"><MapPin className="w-4 h-4 text-cyan-400" />{s.address}</div>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-cyan-200/80">
            {s.places && <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" />{s.places} Plätze</span>}
            {s.pets !== undefined && s.pets !== null && (
                <span className={clsx('flex items-center gap-1', s.pets ? 'text-emerald-400' : 'text-amber-400')}>
                    <PawPrint className="w-3.5 h-3.5" />{s.pets ? 'Katzen willkommen' : 'keine Haustiere'}
                </span>
            )}
        </div>
        {s.note && <div className="text-xs text-cyan-200/60 leading-snug">{s.note}</div>}
        <div className="flex gap-2 mt-auto pt-1">
            {s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="hud-btn px-3 py-1.5 text-xs flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" />{s.phone}</a>}
            {s.address && <a href={mapsLink(s.address)} target="_blank" rel="noreferrer" className="hud-btn px-3 py-1.5 text-xs flex items-center gap-1.5"><Navigation className="w-3.5 h-3.5" />Route</a>}
        </div>
    </div>
);

/**
 * Notfall-Checklisten: ABC-Lage, Spannungs-/Kriegsfall, Ausweichen,
 * dazu Unterkünfte und Notrufnummern. Abhaken wird auf allen Geräten geteilt.
 */
export const NotfallView: React.FC = () => {
    const { data, error, toggle, reset, print, printMappe, printNinaTest, autoPrint } = useNotfall();
    const { snapshot: lage } = useLage();
    const { config } = useConfig();
    const [params, setParams] = useSearchParams();
    const [msg, setMsg] = React.useState<{ text: string; error?: boolean } | null>(null);
    const printerOn = config.printer?.enabled !== false;

    // Empfehlung aus der Lage: Strahlung/ABC-Warnung → ABC, LAGE ≤ 2 → Kriegsfall
    const recommended = React.useMemo(() => {
        if (!lage?.level) return null;
        const floors = lage.floors || [];
        const abcHit = floors.some(f => /strahlung|bfs|abc|chemie|gefahrstoff/i.test(`${f.source} ${f.reason}`));
        if (abcHit) return 'abc';
        if (lage.level <= 2) return 'krieg';
        return null;
    }, [lage]);

    const tab = params.get('liste') || recommended || 'abc';
    const setTab = (id: string) => setParams({ liste: id }, { replace: true });

    React.useEffect(() => {
        if (!msg) return;
        const t = setTimeout(() => setMsg(null), 4000);
        return () => clearTimeout(t);
    }, [msg]);

    const list = data?.lists.find(l => l.id === tab) || null;
    const color = LIST_COLORS[tab] || '#22d3ee';

    const doPrint = async (onlyOpen: boolean) => {
        if (!list) return;
        setMsg({ text: 'Druckt …' });
        try {
            await print(list.id, onlyOpen);
            setMsg({ text: `${list.title} gedruckt` });
        } catch (e) {
            setMsg({ text: (e as Error).message, error: true });
        }
    };

    return (
        <div className="hud hud-mono min-h-full p-3 flex flex-col gap-3">
            <header className="flex flex-wrap items-center gap-3">
                <Link to="/lage" className="hud-btn p-2" title="Zurück zum Lage-Board"><ArrowLeft className="w-5 h-5" /></Link>
                <div>
                    <div className="hud-title">Notfall-Checklisten · Familienplan</div>
                    <div className="text-xs text-cyan-200/60">Eigene Hilfe zum Abarbeiten – maßgeblich sind Sirenen, NINA, Radio und die Anweisungen der Behörden.</div>
                </div>
                {printerOn && (
                    <button className="ml-auto hud-btn px-3 py-2 text-xs flex items-center gap-1.5" title="Alle Checklisten, Unterkünfte, Notruf und fehlenden Vorrat drucken"
                        onClick={async () => {
                            if (!await confirmDialog('Komplette Notfallmappe drucken (alle Listen, Unterkünfte, Notruf, fehlender Vorrat)?')) return;
                            setMsg({ text: 'Notfallmappe wird gedruckt …' });
                            try {
                                const r = await printMappe();
                                setMsg({ text: `Notfallmappe gedruckt (${r.printed.length} Zettel)` });
                            } catch (e) { setMsg({ text: (e as Error).message, error: true }); }
                        }}>
                        <Printer className="w-4 h-4" />Notfallmappe drucken
                    </button>
                )}
                {printerOn && (
                    <button className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5" title="Beispielwarnung im NINA-Format drucken (als TEST gekennzeichnet)"
                        onClick={async () => {
                            setMsg({ text: 'NINA-Testwarnung wird gedruckt …' });
                            try {
                                await printNinaTest();
                                setMsg({ text: 'NINA-Testwarnung gedruckt' });
                            } catch (e) { setMsg({ text: (e as Error).message, error: true }); }
                        }}>
                        <AlertTriangle className="w-4 h-4" />NINA-Test drucken
                    </button>
                )}
                {lage?.level && (
                    <div className={clsx('text-xs px-3 py-1.5 rounded border', !printerOn && 'ml-auto')} style={{ borderColor: lage.level <= 2 ? '#ef4444' : '#22d3ee55', color: lage.level <= 2 ? '#fca5a5' : '#a5f3fc' }}>
                        LAGE {lage.level} · {lage.label}
                    </div>
                )}
            </header>

            {printerOn && autoPrint && (
                <div className={clsx('text-xs px-1', autoPrint.last?.pending ? 'text-amber-300' : 'text-cyan-200/60')}>
                    {!autoPrint.enabled
                        ? 'Automatischer Druck der Notfallmappe ist aus (Admin → Lage-Index → Notfall-Checklisten).'
                        : autoPrint.last?.pending
                            ? `⚠ Notfallmappe konnte nicht vollständig gedruckt werden (${autoPrint.last.error}) – wird beim nächsten Lage-Abruf erneut versucht.`
                            : autoPrint.last
                                ? `🖨 Notfallmappe automatisch gedruckt: ${time(autoPrint.last.at)} (${autoPrint.last.reason})`
                                : 'Bei LAGE 2/1 oder Spannungs-/Verteidigungsfall wird die Notfallmappe automatisch gedruckt.'}
                    {autoPrint.enabled && autoPrint.nina && ' · Neue NINA-Warnungen werden sofort gedruckt.'}
                </div>
            )}

            {recommended && (
                <button onClick={() => setTab(recommended)}
                    className="hud-panel flex items-center gap-3 px-4 py-3 text-left border-red-500/60" style={{ ['--hud' as string]: '#ef4444' }}>
                    <AlertTriangle className="w-6 h-6 text-red-400 hud-blink" />
                    <div>
                        <div className="font-bold text-red-300">Empfohlen: {data?.lists.find(l => l.id === recommended)?.title}</div>
                        <div className="text-xs text-cyan-200/70">{lage?.decisive ? `${lage.decisive.source}: ${lage.decisive.reason}` : lage?.reasons?.[0]}</div>
                    </div>
                </button>
            )}

            {/* Reiter */}
            <nav className="flex flex-wrap gap-2">
                {(data?.lists || []).map(l => {
                    const Icon = LIST_ICONS[l.id] || Check;
                    const p = progress(l, data!.checked);
                    const c = LIST_COLORS[l.id] || '#22d3ee';
                    const active = tab === l.id;
                    return (
                        <button key={l.id} onClick={() => setTab(l.id)}
                            className={clsx('hud-btn px-4 py-2.5 flex items-center gap-2 text-xs', active && 'text-white')}
                            style={active ? { borderColor: c, background: `${c}30`, boxShadow: `0 0 14px ${c}66` } : undefined}>
                            <Icon className="w-4 h-4" style={{ color: c }} />
                            {l.title}
                            <span className="text-xs opacity-70">{p.done}/{p.total}</span>
                        </button>
                    );
                })}
                <button onClick={() => setTab('vorrat')}
                    className={clsx('hud-btn px-4 py-2.5 flex items-center gap-2 text-xs', tab === 'vorrat' && 'text-white bg-cyan-500/30')}>
                    <Package className="w-4 h-4 text-emerald-300" />Notvorrat
                </button>
                <button onClick={() => setTab('unterkunft')}
                    className={clsx('hud-btn px-4 py-2.5 flex items-center gap-2 text-xs', tab === 'unterkunft' && 'text-white bg-cyan-500/30')}>
                    <Home className="w-4 h-4 text-cyan-300" />Unterkünfte &amp; Notruf
                </button>
            </nav>

            {error && <div className="hud-panel px-3 py-2 text-xs text-amber-300">{error}</div>}

            {list && data && (
                <>
                    <div className="hud-panel p-3 flex flex-wrap items-center gap-3" style={{ ['--hud' as string]: color }}>
                        <div className="min-w-0 flex-1">
                            <div className="text-lg font-bold" style={{ color }}>{list.title}</div>
                            <div className="text-xs text-cyan-200/70">{list.subtitle}</div>
                            {(() => {
                                const p = progress(list, data.checked);
                                return (
                                    <div className="mt-2 flex items-center gap-2">
                                        <div className="flex-1 h-2 rounded bg-cyan-950 overflow-hidden">
                                            <div className="h-full" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%`, background: color, boxShadow: `0 0 10px ${color}` }} />
                                        </div>
                                        <span className="text-xs tabular-nums" style={{ color }}>{p.done}/{p.total}</span>
                                    </div>
                                );
                            })()}
                        </div>
                        {printerOn && (
                            <>
                                <button onClick={() => doPrint(false)} className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5"><Printer className="w-4 h-4" />Drucken</button>
                                <button onClick={() => doPrint(true)} className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5"><Printer className="w-4 h-4" />Nur offene</button>
                            </>
                        )}
                        <button
                            onClick={async () => { if (await confirmDialog(`Alle Haken bei „${list.title}“ entfernen?`)) await reset(list.id); }}
                            className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Zurücksetzen</button>
                    </div>
                    <ListView list={list} checked={data.checked} color={color} onToggle={(item, v) => toggle(list.id, item, v)} />
                </>
            )}

            {tab === 'vorrat' && <VorratView printerOn={printerOn} say={(text, err) => setMsg({ text, error: err })} />}

            {tab === 'unterkunft' && data && (
                <div className="grid grid-cols-12 gap-3">
                    <section className="col-span-12 lg:col-span-8">
                        <h3 className="hud-title mb-2">Unterkommen</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {data.shelters.map(s => <ShelterCard key={s.id || s.name} s={s} />)}
                        </div>
                        <div className="text-xs text-cyan-200/50 mt-2">Einträge unter Admin → Lage-Index → Notfall-Checklisten ändern.</div>
                    </section>
                    <section className="col-span-12 lg:col-span-4">
                        <h3 className="hud-title mb-2">Notruf &amp; Kontakte</h3>
                        <div className="hud-panel p-3 space-y-1.5">
                            {data.contacts.map(c => (
                                <a key={c.name + c.phone} href={`tel:${c.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 rounded px-2 py-2 hover:bg-cyan-500/10">
                                    <Phone className="w-4 h-4 text-cyan-300" />
                                    <span className="flex-1 text-sm text-cyan-50">{c.name}</span>
                                    <span className="text-lg font-bold text-cyan-200 hud-glow tabular-nums">{c.phone}</span>
                                </a>
                            ))}
                        </div>
                        <div className="hud-panel p-3 mt-3 text-xs text-cyan-200/80 space-y-1">
                            <div className="hud-title mb-1">Sirenensignale</div>
                            <div><span className="text-red-400 font-bold">Warnung:</span> 1 Minute auf- und abschwellender Heulton</div>
                            <div><span className="text-emerald-400 font-bold">Entwarnung:</span> 1 Minute Dauerton</div>
                            <div className="text-cyan-200/60 pt-1">Radio: MDR Thüringen (UKW) · Warn-App NINA · Cell Broadcast</div>
                        </div>
                    </section>
                </div>
            )}

            {msg && (
                <div className={clsx('fixed bottom-24 left-1/2 -translate-x-1/2 z-[9500] px-4 py-2 rounded-xl text-sm font-medium shadow-xl',
                    msg.error ? 'bg-red-600 text-white' : 'bg-slate-900 text-cyan-100 border border-cyan-500/40')}>
                    {msg.text}
                </div>
            )}
        </div>
    );
};

export default NotfallView;
