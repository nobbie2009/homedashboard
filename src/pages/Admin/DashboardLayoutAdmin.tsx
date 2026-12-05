import React from 'react';
import { confirmDialog } from '../../components/ui/ConfirmDialog';
import clsx from 'clsx';
import { ChevronUp, ChevronDown, ArrowLeftRight, RotateCcw, Eye, EyeOff } from 'lucide-react';
import { useConfig } from '../../contexts/ConfigContext';
import {
    normalizeLayout, packMain, DEFAULT_LAYOUT, WIDGETS, MAIN_COLS, MAX_H,
    DashboardLayout, WidgetSlot, Zone, SidebarSize,
} from '../../components/dashboard/layout';

const btn = 'p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent';
const pill = (active: boolean) => clsx(
    'min-w-[2.25rem] px-2 py-1.5 rounded-lg text-sm font-semibold border',
    active ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
);

const SIZE_LABEL: Record<SidebarSize, string> = { s: 'passend', m: 'mittel', l: 'groß' };

/** Startseite gestalten: Widgets je Bereich anordnen, ein-/ausblenden, Größe wählen. */
export const DashboardLayoutAdmin: React.FC = () => {
    const { config, updateConfig } = useConfig();
    const layout = normalizeLayout(config);

    const save = (next: DashboardLayout) => updateConfig({ dashboard: { ...config.dashboard, layout: next } });
    const setZone = (zone: Zone, slots: WidgetSlot[]) => save({ ...layout, [zone]: slots });
    const patch = (zone: Zone, i: number, p: Partial<WidgetSlot>) =>
        setZone(zone, layout[zone].map((s, j) => (j === i ? { ...s, ...p } : s)));
    const move = (zone: Zone, i: number, dir: -1 | 1) => {
        const list = [...layout[zone]];
        const j = i + dir;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        setZone(zone, list);
    };
    const switchZone = (zone: Zone, i: number) => {
        const other: Zone = zone === 'main' ? 'sidebar' : 'main';
        const slot = layout[zone][i];
        const moved: WidgetSlot = other === 'main'
            ? { id: slot.id, enabled: slot.enabled, w: 1, h: 1 }
            : { id: slot.id, enabled: slot.enabled, size: 'm' };
        save({ ...layout, [zone]: layout[zone].filter((_, j) => j !== i), [other]: [...layout[other], moved] });
    };

    const { placed, rows } = packMain(layout.main);

    const Row: React.FC<{ zone: Zone; slot: WidgetSlot; i: number; count: number }> = ({ zone, slot, i, count }) => (
        <div className={clsx('flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5',
            slot.enabled ? 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700' : 'bg-slate-100/60 dark:bg-slate-900/40 border-dashed border-slate-300 dark:border-slate-700 opacity-70')}>
            <div className="flex gap-1">
                <button className={btn} disabled={i === 0} onClick={() => move(zone, i, -1)} aria-label="Nach oben"><ChevronUp className="w-4 h-4" /></button>
                <button className={btn} disabled={i === count - 1} onClick={() => move(zone, i, 1)} aria-label="Nach unten"><ChevronDown className="w-4 h-4" /></button>
            </div>
            <div className="min-w-[10rem] flex-1">
                <div className="font-semibold">{WIDGETS[slot.id].label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{WIDGETS[slot.id].hint}</div>
            </div>
            {slot.enabled && zone === 'main' && (
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1">
                        <span className="text-xs text-slate-500 mr-1">Breite</span>
                        {Array.from({ length: MAIN_COLS }, (_, k) => k + 1).map(n => (
                            <button key={n} className={pill(slot.w === n)} onClick={() => patch(zone, i, { w: n })}>{n}</button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1">
                        <span className="text-xs text-slate-500 mr-1">Höhe</span>
                        {Array.from({ length: MAX_H }, (_, k) => k + 1).map(n => (
                            <button key={n} className={pill(slot.h === n)} onClick={() => patch(zone, i, { h: n })}>{n}</button>
                        ))}
                    </div>
                </div>
            )}
            {slot.enabled && zone === 'sidebar' && (
                <div className="flex items-center gap-1">
                    <span className="text-xs text-slate-500 mr-1">Höhe</span>
                    {(['s', 'm', 'l'] as const).map(sz => (
                        <button key={sz} className={pill(slot.size === sz)} onClick={() => patch(zone, i, { size: sz })}>{SIZE_LABEL[sz]}</button>
                    ))}
                </div>
            )}
            <div className="flex gap-1 ml-auto">
                <button className={btn} onClick={() => switchZone(zone, i)} title={zone === 'main' ? 'In die Seitenleiste' : 'In den Hauptbereich'} aria-label="Bereich wechseln">
                    <ArrowLeftRight className="w-4 h-4" />
                </button>
                <button className={clsx(btn, 'flex items-center gap-1.5 px-3 text-sm font-medium')} onClick={() => patch(zone, i, { enabled: !slot.enabled })}>
                    {slot.enabled ? <><EyeOff className="w-4 h-4" /> Ausblenden</> : <><Eye className="w-4 h-4" /> Einblenden</>}
                </button>
            </div>
        </div>
    );

    return (
        <section className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-1">Startseite gestalten</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                        Links die Seitenleiste, rechts ein Raster mit 4 Spalten. Reihenfolge mit den Pfeilen, Größe über Breite und Höhe,
                        mit ⇄ wechselt ein Widget den Bereich. Freie Plätze im Raster werden von oben links aufgefüllt.
                    </p>
                </div>
                <button className={clsx(btn, 'flex items-center gap-2 px-3 text-sm')} onClick={async () => { if (await confirmDialog('Startseite auf die Vorgabe zurücksetzen?')) save(DEFAULT_LAYOUT); }}>
                    <RotateCcw className="w-4 h-4" /> Vorgabe
                </button>
            </div>

            {/* Vorschau */}
            <div className="flex gap-2 h-56 max-w-3xl rounded-xl border border-slate-300 dark:border-slate-700 p-2 bg-slate-100 dark:bg-slate-900">
                <div className="flex flex-col gap-1.5 rounded-lg bg-slate-800 p-1.5" style={{ width: { narrow: '18%', normal: '22%', wide: '27%' }[layout.sidebarWidth || 'normal'] }}>
                    {layout.sidebar.filter(s => s.enabled).map(s => (
                        <div key={s.id} className="rounded bg-slate-600 text-[10px] text-slate-100 px-1.5 py-1 truncate"
                            style={{ flex: s.size === 's' ? '0 0 auto' : s.size === 'l' ? '2 1 0' : '1 1 0' }}>{WIDGETS[s.id].label}</div>
                    ))}
                </div>
                <div className="flex-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${MAIN_COLS}, minmax(0,1fr))`, gridTemplateRows: `repeat(${Math.max(rows, 1)}, minmax(0,1fr))` }}>
                    {placed.map(p => (
                        <div key={p.slot.id} className="rounded bg-blue-500/20 border border-blue-500/50 text-[11px] font-medium p-1.5 overflow-hidden"
                            style={{ gridColumn: `${p.col + 1} / span ${p.w}`, gridRow: `${p.row + 1} / span ${p.h}` }}>
                            {WIDGETS[p.slot.id].label}
                        </div>
                    ))}
                </div>
            </div>
            {rows > 4 && <div className="text-sm text-amber-600">Das Raster hat {rows} Zeilen – auf dem Bildschirm wird dann gescrollt. Weniger oder kleinere Widgets passen ohne Scrollen.</div>}

            <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                    <h4 className="font-semibold">Seitenleiste</h4>
                    <div className="flex items-center gap-1 text-sm">
                        <span className="text-xs text-slate-500 mr-1">Breite</span>
                        {([['narrow', 'schmal'], ['normal', 'normal'], ['wide', 'breit']] as const).map(([k, l]) => (
                            <button key={k} className={pill((layout.sidebarWidth || 'normal') === k)} onClick={() => save({ ...layout, sidebarWidth: k })}>{l}</button>
                        ))}
                    </div>
                </div>
                {layout.sidebar.length === 0 && <div className="text-sm text-slate-500">Leer – die Seitenleiste wird dann nicht angezeigt.</div>}
                {layout.sidebar.map((s, i) => <Row key={s.id} zone="sidebar" slot={s} i={i} count={layout.sidebar.length} />)}
            </div>

            <div className="space-y-2">
                <h4 className="font-semibold">Hauptbereich</h4>
                {layout.main.map((s, i) => <Row key={s.id} zone="main" slot={s} i={i} count={layout.main.length} />)}
            </div>
        </section>
    );
};

export default DashboardLayoutAdmin;
