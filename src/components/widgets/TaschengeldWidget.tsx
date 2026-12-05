import React from 'react';
import { Link } from 'react-router-dom';
import { useTaschengeld } from '../../hooks/useTaschengeld';
import { formatEuro } from '../../utils/euro';

/** Kachel „Taschengeld“: frei verfügbares Geld je Kind und Hinweis auf offene Eingänge. */
export const TaschengeldWidget: React.FC = () => {
    const { kinder, error, configured } = useTaschengeld();

    let body: React.ReactNode;
    if (!configured) {
        body = <p className="text-sm text-slate-500 dark:text-slate-400">In Admin → Taschengeld einrichten</p>;
    } else if (error && !kinder) {
        body = <p className="text-sm text-slate-500 dark:text-slate-400">Taschengeld nicht erreichbar</p>;
    } else if (!kinder) {
        body = <p className="text-sm text-slate-500 dark:text-slate-400">Lade…</p>;
    } else {
        body = kinder.map(k => (
            <div key={k.id} className="flex items-center gap-3 bg-slate-300/40 dark:bg-slate-700/40 rounded-lg px-3 py-1.5">
                <span className="text-3xl leading-none" aria-hidden="true">{k.bild}</span>
                <div className="min-w-0 flex-1">
                    <div className="text-xs uppercase font-medium text-slate-600 dark:text-slate-300 truncate">{k.name}</div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white leading-tight">{formatEuro(k.verfuegbar)}</div>
                </div>
                {k.offenerEingang > 0 ? (
                    <span className="flex-shrink-0 animate-pulse rounded-full bg-amber-400 text-amber-950 font-bold text-sm px-3 py-1">
                        🔔 {formatEuro(k.offenerEingang)} aufteilen!
                    </span>
                ) : k.gebunden > 0 ? (
                    <span className="flex-shrink-0 text-sm text-slate-600 dark:text-slate-300">Sparen {formatEuro(k.gebunden)}</span>
                ) : null}
            </div>
        ));
    }

    return (
        <Link
            to="/taschengeld"
            className="widget-card flex flex-col p-4 bg-slate-200/60 dark:bg-slate-800/60 rounded-xl backdrop-blur-md shadow-lg w-full h-full border border-slate-300 dark:border-slate-700 overflow-hidden"
        >
            <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-2 uppercase tracking-wider">💰 Taschengeld</h3>
            <div className="flex-1 flex flex-col justify-around gap-2">{body}</div>
        </Link>
    );
};
