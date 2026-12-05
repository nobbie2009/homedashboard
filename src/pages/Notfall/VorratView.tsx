import React from 'react';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import clsx from 'clsx';
import { Printer, ShoppingCart, Minus, Plus, Droplets, Utensils, Cat, AlertTriangle, CheckCheck } from 'lucide-react';
import { useVorrat, VorratItem, VorratSettings, VorratStatus } from '../../hooks/useVorrat';

const STATUS: Record<VorratStatus, { color: string; label: string }> = {
    ok: { color: '#10b981', label: 'vollständig' },
    soon: { color: '#facc15', label: 'MHD bald' },
    low: { color: '#f59e0b', label: 'zu wenig' },
    missing: { color: '#ef4444', label: 'fehlt' },
    expired: { color: '#ef4444', label: 'MHD abgelaufen' },
};

const mhdText = (m: string | null) => (m ? m.split('-').reverse().join('/') : '');
const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const stepOf = (unit: string) => (['kg', 'l'].includes(unit) ? 0.5 : 1);

const Stepper: React.FC<{ label: string; value: number; min: number; max: number; onChange: (v: number) => void }> = ({ label, value, min, max, onChange }) => (
    <div className="flex flex-col items-center gap-1">
        <span className="text-xs uppercase tracking-widest text-cyan-300/70">{label}</span>
        <div className="flex items-center gap-1">
            <button className="hud-btn p-1.5" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`${label} weniger`}><Minus className="w-4 h-4" /></button>
            <span className="w-8 text-center text-xl font-bold text-cyan-50 tabular-nums">{value}</span>
            <button className="hud-btn p-1.5" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label} mehr`}><Plus className="w-4 h-4" /></button>
        </div>
    </div>
);

const Gauge: React.FC<{ icon: React.ElementType; label: string; days: number | undefined; target: number }> = ({ icon: Icon, label, days, target }) => {
    if (days === undefined) return null;
    const ratio = Math.min(1, days / target);
    const color = ratio >= 1 ? '#10b981' : ratio >= 0.5 ? '#f59e0b' : '#ef4444';
    return (
        <div className="flex items-center gap-3 min-w-[170px]">
            <Icon className="w-7 h-7" style={{ color }} />
            <div className="flex-1">
                <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold tabular-nums" style={{ color, textShadow: `0 0 10px ${color}88` }}>{fmt(days)}</span>
                    <span className="text-xs text-cyan-200/70">/ {target} Tage {label}</span>
                </div>
                <div className="h-1.5 rounded bg-cyan-950 overflow-hidden mt-1">
                    <div className="h-full" style={{ width: `${ratio * 100}%`, background: color }} />
                </div>
            </div>
        </div>
    );
};

const Row: React.FC<{ item: VorratItem; onSet: (patch: { have?: number; mhd?: string | null }) => void }> = ({ item, onSet }) => {
    const [have, setHave] = React.useState(String(item.have || ''));
    React.useEffect(() => setHave(item.have ? String(item.have).replace('.', ',') : ''), [item.have]);
    const commit = () => {
        const n = Number(have.replace(',', '.')) || 0;
        if (n !== item.have) onSet({ have: Math.max(0, n) });
    };
    const st = STATUS[item.status];
    const step = stepOf(item.unit);
    return (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5 rounded-md hover:bg-cyan-500/5">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: st.color, boxShadow: `0 0 6px ${st.color}` }} title={st.label} />
            <div className="min-w-0 flex-1 basis-40">
                <div className="text-sm text-cyan-50 leading-tight">{item.name}</div>
                <div className="text-xs text-cyan-300/60 leading-tight">
                    Soll {fmt(item.soll)} {item.unit}{item.note ? ` · ${item.note}` : ''}
                    {item.status !== 'ok' && <span style={{ color: st.color }}> · {st.label}</span>}
                </div>
            </div>
            <div className="flex items-center gap-1">
                <button className="hud-btn p-1" onClick={() => onSet({ have: Math.max(0, Math.round((item.have - step) * 100) / 100) })} aria-label="weniger"><Minus className="w-3.5 h-3.5" /></button>
                <input inputMode="decimal" value={have} onChange={e => setHave(e.target.value)} onBlur={commit}
                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    className="w-14 bg-cyan-950/60 border border-cyan-500/30 rounded px-1.5 py-1 text-right text-sm text-cyan-50 tabular-nums" aria-label={`${item.name} vorhanden`} />
                <button className="hud-btn p-1" onClick={() => onSet({ have: Math.round((item.have + step) * 100) / 100 })} aria-label="mehr"><Plus className="w-3.5 h-3.5" /></button>
                <span className="w-16 text-xs text-cyan-300/70 truncate">{item.unit}</span>
                <button className="hud-btn p-1" title="Soll-Menge vorhanden" onClick={() => onSet({ have: item.soll })}><CheckCheck className="w-3.5 h-3.5" /></button>
            </div>
            <input type="month" value={item.mhd || ''} onChange={e => onSet({ mhd: e.target.value || null })}
                className={clsx('bg-cyan-950/60 border rounded px-1.5 py-1 text-xs text-cyan-100 w-[120px]',
                    item.status === 'expired' ? 'border-red-500' : item.status === 'soon' ? 'border-yellow-400' : 'border-cyan-500/30')}
                title="Mindesthaltbarkeit (ältester Posten)" aria-label={`${item.name} MHD`} />
        </div>
    );
};

/** Notvorrat mit Soll-Mengen für den Haushalt (BBK-Empfehlung, hochgerechnet). */
export const VorratView: React.FC<{ printerOn: boolean; say: (text: string, error?: boolean) => void }> = ({ printerOn, say }) => {
    const { data, error, setItem, setSettings, print, toShopping } = useVorrat();
    if (!data) return <div className="hud-panel p-4 text-sm text-cyan-200/70">{error || 'Lade Vorrat …'}</div>;
    const s = data.settings;
    const set = (k: keyof VorratSettings) => (v: number) => setSettings({ [k]: v }).catch(e => say(e.message, true));
    const warn = data.groups.flatMap(g => g.items).filter(i => i.status === 'expired' || i.status === 'soon');

    const run = async (fn: () => Promise<string>) => {
        say('Bitte warten …');
        try { say(await fn()); } catch (e) { say((e as Error).message, true); }
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="hud-panel p-3 flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="flex gap-4">
                    <Stepper label="Erwachsene" value={s.adults} min={0} max={20} onChange={set('adults')} />
                    <Stepper label="Kinder" value={s.kids} min={0} max={20} onChange={set('kids')} />
                    <Stepper label="Katzen" value={s.cats} min={0} max={20} onChange={set('cats')} />
                    <Stepper label="Tage" value={s.days} min={1} max={90} onChange={set('days')} />
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2 flex-1">
                    <Gauge icon={Droplets} label="Wasser" days={data.coverage.Wasser} target={s.days} />
                    <Gauge icon={Utensils} label="Essen" days={data.coverage.Essen} target={s.days} />
                    {s.cats > 0 && <Gauge icon={Cat} label="Katzen" days={data.coverage.Katzen} target={s.days} />}
                </div>
                <div className="flex flex-wrap gap-2">
                    <button className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5"
                        onClick={async () => (await confirmDialog('Fehlende und abgelaufene Posten auf die Einkaufsliste setzen?')) && run(async () => {
                            const r = await toShopping();
                            return r.added.length ? `${r.added.length} Posten auf die Einkaufsliste gesetzt${r.skipped ? ` (${r.skipped} standen schon drauf)` : ''}` : 'Nichts Neues für die Einkaufsliste';
                        })}>
                        <ShoppingCart className="w-4 h-4" />Auf Einkaufsliste
                    </button>
                    {printerOn && (
                        <>
                            <button className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5" onClick={() => run(async () => { await print(true); return 'Fehlliste gedruckt'; })}><Printer className="w-4 h-4" />Fehlendes drucken</button>
                            <button className="hud-btn px-3 py-2 text-xs flex items-center gap-1.5" onClick={() => run(async () => { await print(false); return 'Vorratsliste gedruckt'; })}><Printer className="w-4 h-4" />Alles drucken</button>
                        </>
                    )}
                </div>
                <div className="w-full text-xs text-cyan-200/60">
                    {data.counts.ok}/{data.counts.total} Posten vollständig · {data.counts.missing} fehlen oder zu wenig
                    {' · '}Mengen nach BBK-Checkliste (2 l Wasser und ca. 2 200 kcal je Person und Tag). Bestand und MHD gelten für alle Geräte.
                </div>
            </div>

            {warn.length > 0 && (
                <div className="hud-panel p-3 flex flex-wrap items-center gap-x-4 gap-y-1" style={{ ['--hud' as string]: '#facc15' }}>
                    <AlertTriangle className="w-5 h-5 text-yellow-400" />
                    {warn.map(i => (
                        <span key={i.id} className="text-xs" style={{ color: STATUS[i.status].color }}>{i.name} · MHD {mhdText(i.mhd)}{i.status === 'expired' ? ' abgelaufen' : ''}</span>
                    ))}
                    <span className="text-xs text-cyan-200/60">Aufbrauchen und nachkaufen</span>
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                {data.groups.map(g => {
                    const ok = g.items.filter(i => i.status === 'ok' || i.status === 'soon').length;
                    return (
                        <section key={g.title} className="hud-panel p-2">
                            <div className="flex items-center gap-2 px-2 mb-1">
                                <h3 className="hud-title">{g.title}</h3>
                                <span className="ml-auto text-xs text-cyan-200/60">{ok}/{g.items.length}</span>
                            </div>
                            {g.items.map(i => <Row key={i.id} item={i} onSet={p => setItem(i.id, p)} />)}
                        </section>
                    );
                })}
            </div>
        </div>
    );
};

export default VorratView;
