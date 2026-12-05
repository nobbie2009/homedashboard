import React from 'react';
import { Skeleton } from '../../components/Skeleton';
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
        body = <div className="space-y-2"><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-4/5" /></div>;
    } else {
        body = kinder.map(k => (
            <div
                key={k.id}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 bg-slate-300/40 dark:bg-slate-700/40 border ${k.offenerEingang > 0 ? 'border-amber-400' : 'border-transparent'}`}
            >
                <span className="text-2xl leading-none flex-shrink-0" aria-hidden="true">{k.bild}</span>
                <div className="min-w-0 flex-1">
                    {k.offenerEingang > 0 ? (
                        <div className="text-xs font-bold text-amber-500 truncate leading-tight animate-pulse" title={k.name}>
                            🔔 {formatEuro(k.offenerEingang)} aufteilen!
                        </div>
                    ) : (
                        <div className="text-xs uppercase font-medium text-slate-600 dark:text-slate-300 truncate leading-tight">{k.name}</div>
                    )}
                    <div className="flex items-baseline gap-2 whitespace-nowrap">
                        <span className="text-xl font-bold text-slate-900 dark:text-white leading-tight">{formatEuro(k.verfuegbar)}</span>
                        {k.gebunden > 0 && (
                            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">🐷 {formatEuro(k.gebunden)}</span>
                        )}
                    </div>
                </div>
            </div>
        ));
    }

    return (
        <Link
            to="/taschengeld"
            className="widget-card flex flex-col p-4 bg-slate-200/60 dark:bg-slate-800/60 rounded-xl backdrop-blur-md shadow-lg w-full h-full border border-slate-300 dark:border-slate-700 overflow-hidden"
        >
            <h3 className="text-lg font-semibold text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-wide truncate">Taschengeld</h3>
            <div className="flex-1 flex flex-col justify-around gap-1.5 min-h-0">{body}</div>
            {error && kinder && (
                <p className="text-xs text-amber-500 truncate" title={error}>⚠ Nicht aktuell – Taschengeld nicht erreichbar</p>
            )}
        </Link>
    );
};
