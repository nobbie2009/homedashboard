import React from 'react';
import { NavLink } from 'react-router-dom';
import clsx from 'clsx';
import type { NavItem } from './navItems';

/** Große Kacheln für alle Bereiche, die nicht als fester Reiter unten stehen. */
export const MoreSheet: React.FC<{ open: boolean; items: NavItem[]; onClose: () => void }> = ({ open, items, onClose }) => {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-40 flex items-end" onClick={onClose}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" />
            <div
                className="relative w-full mb-[96px] mx-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 animate-[fadein_0.15s_ease-out]"
                onClick={e => e.stopPropagation()}
            >
                <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(items.length, 3), 6)}, minmax(0, 1fr))` }}>
                    {items.map(item => (
                        <NavLink
                            key={item.id}
                            to={item.path}
                            onClick={onClose}
                            className={({ isActive }) => clsx(
                                'flex flex-col items-center justify-center gap-2 min-h-[112px] rounded-2xl border text-lg font-semibold transition active:scale-95',
                                isActive
                                    ? 'bg-blue-50 border-blue-400 text-blue-700 dark:bg-blue-500/15 dark:border-blue-400 dark:text-blue-300'
                                    : item.id === 'notfall'
                                        ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/40 dark:text-red-300'
                                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                            )}
                        >
                            <item.icon className="w-10 h-10" />
                            {item.label}
                        </NavLink>
                    ))}
                </div>
            </div>
        </div>
    );
};
