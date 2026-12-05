import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import clsx from 'clsx';

/**
 * Eigene, große Bestätigungs- und Hinweisdialoge statt window.confirm/alert.
 * Die Browser-Popups sind auf dem Touch-Kiosk winzig und blockieren die Seite.
 *
 *   if (!(await confirmDialog('Wirklich löschen?', { danger: true }))) return;
 *   showAlert('Speichern fehlgeschlagen');
 *
 * <DialogHost /> muss einmal in der App eingehängt sein.
 */
interface Request {
    id: number;
    message: string;
    title?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    alertOnly?: boolean;
    resolve: (ok: boolean) => void;
}

export interface ConfirmOptions {
    title?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    /** Rote Bestätigung für gefährliche Aktionen */
    danger?: boolean;
}

let queue: Request[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export const confirmDialog = (message: string, opts: ConfirmOptions = {}): Promise<boolean> =>
    new Promise(resolve => {
        queue = [...queue, { id: nextId++, message, ...opts, resolve }];
        emit();
    });

export const showAlert = (message: string, title?: string): Promise<void> =>
    new Promise(resolve => {
        queue = [...queue, { id: nextId++, message, title, alertOnly: true, confirmLabel: 'OK', resolve: () => resolve() }];
        emit();
    });

export const DialogHost: React.FC = () => {
    const [, force] = React.useReducer(x => x + 1, 0);
    React.useEffect(() => {
        listeners.add(force);
        return () => { listeners.delete(force); };
    }, []);
    const current = queue[0];
    if (!current) return null;

    const close = (ok: boolean) => {
        queue = queue.slice(1);
        current.resolve(ok);
        emit();
    };
    const Icon = current.danger ? AlertTriangle : Info;

    return (
        <div
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-6"
            onClick={() => close(false)}
        >
            <div
                role="alertdialog"
                aria-modal="true"
                className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-8"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex items-start gap-4">
                    <div className={clsx('flex-none w-12 h-12 rounded-2xl flex items-center justify-center',
                        current.danger ? 'bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300' : 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300')}>
                        <Icon className="w-7 h-7" />
                    </div>
                    <div className="min-w-0">
                        {current.title && <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">{current.title}</h2>}
                        <p className="text-lg text-slate-700 dark:text-slate-200 whitespace-pre-line">{current.message}</p>
                    </div>
                </div>
                <div className="mt-8 flex gap-3 justify-end">
                    {!current.alertOnly && (
                        <button
                            onClick={() => close(false)}
                            className="min-h-[56px] px-7 rounded-2xl text-lg font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition"
                        >
                            {current.cancelLabel || 'Abbrechen'}
                        </button>
                    )}
                    <button
                        autoFocus
                        onClick={() => close(true)}
                        className={clsx('min-h-[56px] px-7 rounded-2xl text-lg font-bold text-white active:scale-95 transition',
                            current.danger ? 'bg-red-600 hover:bg-red-500' : 'bg-blue-600 hover:bg-blue-500')}
                    >
                        {current.confirmLabel || (current.danger ? 'Ja, ausführen' : 'OK')}
                    </button>
                </div>
            </div>
        </div>
    );
};
