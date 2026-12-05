import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Trophy, PiggyBank } from 'lucide-react';
import clsx from 'clsx';
import ChoresView from '../Chores/ChoresView';
import RewardBoard from '../Rewards/RewardBoard';
import TaschengeldView from '../Taschengeld/TaschengeldView';

const TABS = [
    { id: 'aufgaben', label: 'Aufgaben', icon: ClipboardCheck },
    { id: 'sterne', label: 'Sterne', icon: Trophy },
    { id: 'taschengeld', label: 'Taschengeld', icon: PiggyBank },
] as const;
type TabId = typeof TABS[number]['id'];

/** Aufgaben, Sterne und Taschengeld als ein Bereich mit großen Umschaltern. */
export const FamilyView: React.FC = () => {
    const [params, setParams] = useSearchParams();
    const fromUrl = params.get('tab') as TabId | null;
    const tab: TabId = TABS.some(t => t.id === fromUrl) ? fromUrl! : 'aufgaben';

    return (
        <div className="h-full flex flex-col gap-4 min-h-0">
            <div className="flex-none flex gap-2 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 self-start">
                {TABS.map(t => (
                    <button
                        key={t.id}
                        onClick={() => setParams({ tab: t.id }, { replace: true })}
                        className={clsx(
                            'flex items-center gap-2 px-6 min-h-[48px] rounded-xl text-lg font-semibold transition active:scale-95',
                            tab === t.id
                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                        )}
                    >
                        <t.icon className="w-6 h-6" />
                        {t.label}
                    </button>
                ))}
            </div>
            <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
                {tab === 'aufgaben' && <ChoresView />}
                {tab === 'sterne' && <RewardBoard />}
                {tab === 'taschengeld' && <TaschengeldView />}
            </div>
        </div>
    );
};

export default FamilyView;
