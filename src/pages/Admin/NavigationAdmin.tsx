import React from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Pin, PinOff } from 'lucide-react';
import { useConfig } from '../../contexts/ConfigContext';
import { splitNav, MAX_PINNED, NavId } from '../../components/layout/navItems';

const btn = 'p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30';

/** Untere Leiste: welche Bereiche als feste Reiter stehen, der Rest landet unter „Mehr“. */
export const NavigationAdmin: React.FC = () => {
    const { config, updateConfig } = useConfig();
    const { pinned, more } = splitNav(config);
    const ids = pinned.map(p => p.id);
    const save = (next: NavId[]) => updateConfig({ navigation: { ...config.navigation, pinned: next } });
    const move = (i: number, dir: -1 | 1) => {
        const list = [...ids];
        const j = i + dir;
        if (j < 1 || j >= list.length) return; // „Heute“ bleibt vorne
        [list[i], list[j]] = [list[j], list[i]];
        save(list);
    };

    return (
        <section className="space-y-4">
            <div>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-1">Untere Leiste</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                    Bis zu {MAX_PINNED} Bereiche stehen als feste Reiter unten, alle anderen findest du unter „Mehr“. „Heute“ bleibt immer vorne.
                </p>
            </div>
            <div>
                <h4 className="font-semibold mb-2">Feste Reiter</h4>
                <div className="flex flex-wrap gap-2">
                    {pinned.map((item, i) => (
                        <div key={item.id} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 px-2 py-2">
                            <button className={btn} disabled={i <= 1} onClick={() => move(i, -1)} aria-label="Nach links"><ChevronLeft className="w-4 h-4" /></button>
                            <item.icon className="w-5 h-5" />
                            <span className="font-semibold">{item.label}</span>
                            <button className={btn} disabled={i === 0 || i === pinned.length - 1} onClick={() => move(i, 1)} aria-label="Nach rechts"><ChevronRight className="w-4 h-4" /></button>
                            {item.id !== 'heute' && (
                                <button className={clsx(btn, 'flex items-center gap-1 text-sm')} onClick={() => save(ids.filter(id => id !== item.id))}>
                                    <PinOff className="w-4 h-4" /> Nach „Mehr“
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>
            <div>
                <h4 className="font-semibold mb-2">Unter „Mehr“</h4>
                {more.length === 0 && <div className="text-sm text-slate-500">Alles steht als fester Reiter unten.</div>}
                <div className="flex flex-wrap gap-2">
                    {more.map(item => (
                        <button
                            key={item.id}
                            disabled={ids.length >= MAX_PINNED}
                            onClick={() => save([...ids, item.id])}
                            className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                            title={ids.length >= MAX_PINNED ? `Höchstens ${MAX_PINNED} feste Reiter` : 'Als festen Reiter anheften'}
                        >
                            <item.icon className="w-5 h-5" /> {item.label} <Pin className="w-4 h-4 text-slate-400" />
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
};

export const NightModeAdmin: React.FC = () => {
    const { config, updateConfig } = useConfig();
    const n = config.nightMode || {};
    const set = (p: Partial<NonNullable<typeof config.nightMode>>) => updateConfig({ nightMode: { ...n, ...p } });
    const input = 'bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-lg';
    return (
        <section className="space-y-4">
            <div>
                <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-1">Nachtmodus</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                    Im Zeitfenster wird das Board nach zwei Minuten ohne Berührung gedimmt, warm eingefärbt und die Startseite
                    zeigt nur Uhr, Wetter und die Termine von heute. Eine Berührung macht es wieder normal hell.
                </p>
            </div>
            <label className="flex items-center gap-3">
                <input type="checkbox" className="w-5 h-5" checked={!!n.enabled} onChange={e => set({ enabled: e.target.checked })} />
                <span>Nachtmodus verwenden</span>
            </label>
            {n.enabled && (
                <div className="flex flex-wrap items-end gap-6">
                    <label className="flex flex-col gap-1 text-sm">Von
                        <input type="time" className={input} value={n.start || '21:00'} onChange={e => set({ start: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1 text-sm">Bis
                        <input type="time" className={input} value={n.end || '06:30'} onChange={e => set({ end: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1 text-sm min-w-[16rem]">Helligkeit: {n.brightness ?? 45} %
                        <input type="range" min={20} max={100} step={5} value={n.brightness ?? 45} onChange={e => set({ brightness: Number(e.target.value) })} />
                    </label>
                </div>
            )}
        </section>
    );
};
