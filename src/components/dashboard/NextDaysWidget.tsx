import React from 'react';
import { Skeleton } from '../../components/Skeleton';
import { addDays, format, isTomorrow } from 'date-fns';
import { de } from 'date-fns/locale';
import { Cake } from 'lucide-react';
import { useConfig } from '../../contexts/ConfigContext';
import { useGoogleEvents, occursOnDay } from '../../hooks/useGoogleEvents';

/** Die kommenden Tage als Karten; so viele Spalten, wie in die Breite passen. */
export const NextDaysWidget: React.FC = () => {
    const { config } = useConfig();
    const { events, loading, error } = useGoogleEvents({ scope: 'weekWidget' });
    const days = Array.from({ length: 6 }, (_, i) => addDays(new Date(), i + 1))
        .map(day => ({ day, list: events.filter(e => occursOnDay(e, day)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime()) }));

    return (
        <div className="widget-card w-full h-full flex flex-col p-4 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <h3 className="text-lg font-bold mb-2 text-slate-600 dark:text-slate-300">Die nächsten Tage</h3>
            {error ? <div className="text-sm text-red-500">Fehler: {error}</div>
                : loading && events.length === 0 ? <div className="flex gap-3 h-full">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="flex-1 h-full min-h-[80px] rounded-xl" />)}</div>
                : (
                    <div className="flex-1 min-h-0 grid gap-2 overflow-y-auto custom-scrollbar" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gridAutoRows: 'min-content' }}>
                        {days.map(({ day, list }) => (
                            <div key={day.toISOString()} className="rounded-xl bg-slate-100 dark:bg-slate-700/50 p-3 min-w-0">
                                <div className={`font-bold capitalize ${isTomorrow(day) ? 'text-blue-600 dark:text-blue-400' : ''}`}>
                                    {isTomorrow(day) ? 'Morgen' : format(day, 'EEE d.', { locale: de })}
                                </div>
                                {list.length === 0 ? <div className="text-sm text-slate-400">frei</div> : list.slice(0, 4).map(e => (
                                    <div key={e.id} className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 min-w-0">
                                        {e.isBirthday ? <Cake className="w-3.5 h-3.5 text-pink-500 flex-shrink-0" />
                                            : <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: config.google?.calendarColors?.[e.calendarId] || e.color || '#60a5fa' }} />}
                                        <span className="tabular-nums text-slate-400 flex-shrink-0">{e.allDay ? '' : format(e.start, 'HH:mm')}</span>
                                        <span className="truncate">{e.title}</span>
                                    </div>
                                ))}
                                {list.length > 4 && <div className="text-xs text-slate-400">+{list.length - 4} weitere</div>}
                            </div>
                        ))}
                    </div>
                )}
        </div>
    );
};
