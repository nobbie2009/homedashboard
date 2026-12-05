import React from 'react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { Sunrise, Sunset } from 'lucide-react';
import { useConfig } from '../../contexts/ConfigContext';
import { useWeather } from '../../hooks/useWeather';

/** Große Uhr; die Schrift wächst mit der Breite des Platzes (Seitenleiste oder Raster). */
export const ClockWidget: React.FC = () => {
    const { config } = useConfig();
    const { weather } = useWeather();
    const [now, setNow] = React.useState(new Date());
    React.useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(t);
    }, []);
    return (
        <div className="w-full" style={{ containerType: 'inline-size' }}>
            <div className="flex items-baseline gap-2">
                <span className="font-black tabular-nums leading-[0.9] tracking-tighter" style={{ fontSize: 'min(30cqw, 10rem)' }}>
                    {format(now, 'HH:mm')}
                </span>
                {config.showSeconds && (
                    <span className="font-mono opacity-50" style={{ fontSize: 'min(9cqw, 3rem)' }}>{format(now, 'ss')}</span>
                )}
            </div>
            <div className="mt-2 font-semibold capitalize" style={{ fontSize: 'min(6.5cqw, 1.75rem)' }}>
                {format(now, 'EEEE, d. MMMM', { locale: de })}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm opacity-70">
                <span>KW {format(now, 'w', { locale: de })}</span>
                {weather?.sunrise && <span className="flex items-center gap-1"><Sunrise className="w-4 h-4" />{weather.sunrise}</span>}
                {weather?.sunset && <span className="flex items-center gap-1"><Sunset className="w-4 h-4" />{weather.sunset}</span>}
            </div>
        </div>
    );
};
