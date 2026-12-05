import React from 'react';
import { Skeleton } from '../../components/Skeleton';
import { format, differenceInMinutes } from 'date-fns';
import { Cake, MapPin, CalendarCheck } from 'lucide-react';
import { useGoogleEvents, occursOnDay, CalendarEvent } from '../../hooks/useGoogleEvents';

const fmtGap = (min: number) => min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;

type Row =
    | { kind: 'event'; event: CalendarEvent; past: boolean; running: boolean }
    | { kind: 'now'; label: string };

/** Heute als Zeitleiste: ganztägige oben, dann der Tag mit Jetzt-Markierung und freier Zeit. */
export const TimelineWidget: React.FC = () => {
    const { events, loading, error } = useGoogleEvents({ scope: 'today' });
    const [now, setNow] = React.useState(new Date());
    React.useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60_000);
        return () => clearInterval(t);
    }, []);

    const today = events.filter(e => occursOnDay(e, now)).sort((a, b) => a.start.getTime() - b.start.getTime());
    const allDay = today.filter(e => e.allDay);
    const timed = today.filter(e => !e.allDay);

    const rows: Row[] = [];
    let nowPlaced = false;
    for (const e of timed) {
        const past = e.end <= now;
        const running = e.start <= now && e.end > now;
        if (!nowPlaced && !past) {
            nowPlaced = true;
            if (!running) {
                const gap = differenceInMinutes(e.start, now);
                rows.push({ kind: 'now', label: gap > 15 ? `Frei bis ${format(e.start, 'HH:mm')} · noch ${fmtGap(gap)}` : `Gleich: ${e.title}` });
            }
        }
        rows.push({ kind: 'event', event: e, past, running });
    }
    if (!nowPlaced) rows.push({ kind: 'now', label: timed.length ? 'Für heute ist nichts mehr geplant' : 'Heute keine Termine' });

    return (
        <div className="widget-card w-full h-full flex flex-col p-5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="flex items-baseline justify-between mb-3">
                <h3 className="text-2xl font-bold">Heute</h3>
                {today.length > 0 && <span className="text-sm text-slate-500 dark:text-slate-400">{today.length} Termin{today.length === 1 ? '' : 'e'}</span>}
            </div>
            {error === 'AUTH_REQUIRED' ? (
                <div className="text-amber-500 font-semibold">Google-Anmeldung abgelaufen – bitte in den Einstellungen unter Kalender neu verbinden.</div>
            ) : error ? (
                <div className="text-red-500 text-sm">Fehler: {error}</div>
            ) : loading && today.length === 0 ? (
                <div className="space-y-3 w-full"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-6 w-1/2" /><Skeleton className="h-6 w-3/4" /></div>
            ) : (
                <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-1.5">
                    {allDay.map(e => (
                        <div key={e.id} className="flex items-center gap-3 rounded-xl px-3 py-2 bg-slate-100 dark:bg-slate-700/50">
                            {e.isBirthday ? <Cake className="w-5 h-5 text-pink-500 flex-shrink-0" /> : <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: e.color || '#8b5cf6' }} />}
                            <span className="text-lg font-semibold truncate">{e.title}</span>
                            <span className="ml-auto text-xs uppercase tracking-wide text-slate-500">ganztägig</span>
                        </div>
                    ))}
                    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3">
                        {rows.map((r, i) => r.kind === 'now' ? (
                            <React.Fragment key={`now-${i}`}>
                                <div className="py-2.5 text-sm font-bold text-blue-600 dark:text-blue-400">jetzt</div>
                                <div className="my-1 flex items-center gap-2 rounded-r-xl border-l-4 border-blue-500 bg-blue-50 dark:bg-blue-500/10 px-3 py-2 font-semibold text-blue-900 dark:text-blue-200">
                                    {timed.length === 0 && <CalendarCheck className="w-5 h-5" />}{r.label}
                                </div>
                            </React.Fragment>
                        ) : (
                            <React.Fragment key={r.event.id}>
                                <div className={`py-2.5 tabular-nums ${r.past ? 'text-slate-400' : 'text-slate-600 dark:text-slate-300'}`}>
                                    <div className="text-lg font-bold leading-tight">{format(r.event.start, 'HH:mm')}</div>
                                    <div className="text-xs">{format(r.event.end, 'HH:mm')}</div>
                                </div>
                                <div className={`my-1 border-l-4 px-3 py-2 rounded-r-xl ${r.running ? 'bg-slate-100 dark:bg-slate-700/60' : ''} ${r.past ? 'opacity-45' : ''}`}
                                    style={{ borderLeftColor: r.event.color || '#3b82f6' }}>
                                    <div className="text-xl font-semibold leading-tight truncate">{r.event.title}</div>
                                    <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                                        {r.running && <span className="font-bold text-green-600 dark:text-green-400">läuft</span>}
                                        {r.event.location && <span className="flex items-center gap-1 truncate"><MapPin className="w-3.5 h-3.5" />{r.event.location}</span>}
                                    </div>
                                </div>
                            </React.Fragment>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};
