import React from 'react';
import { Skeleton } from '../../components/Skeleton';
import { Cloud, CloudRain, Sun, CloudSnow, CloudLightning, CloudFog, AlertTriangle } from 'lucide-react';
import { useWeather, weatherDescription } from '../../hooks/useWeather';

export const WeatherIcon: React.FC<{ code: number; className?: string }> = ({ code, className }) => {
    if (code >= 95) return <CloudLightning className={className} />;
    if (code >= 71) return <CloudSnow className={className} />;
    if (code >= 51) return <CloudRain className={className} />;
    if (code >= 45) return <CloudFog className={className} />;
    if (code >= 1) return <Cloud className={className} />;
    return <Sun className={className} />;
};

/** Aktuelles Wetter, die nächsten Tage und – falls vorhanden – DWD-Warnungen. */
export const WeatherWidget: React.FC = () => {
    const { weather, alerts, loading } = useWeather();
    if (!weather) {
        return loading
            ? <div className="space-y-2 w-full"><Skeleton className="h-10 w-1/2 !bg-slate-500/30" /><Skeleton className="h-4 w-3/4 !bg-slate-500/30" /></div>
            : <div className="text-base opacity-70">Wetter nicht verfügbar</div>;
    }
    const events = Array.from(new Set(alerts.map(a => a.event_de || a.headline_de).filter(Boolean)));
    return (
        <div className="w-full space-y-3">
            <div className="flex items-center gap-3">
                <WeatherIcon code={weather.current.code} className="w-12 h-12 text-amber-400 flex-shrink-0" />
                <div>
                    <div className="text-5xl font-bold leading-none tabular-nums">{weather.current.temp}°</div>
                    <div className="text-sm opacity-70 mt-1">
                        {weatherDescription(weather.current.code)}
                        {weather.forecast[0] && ` · ${weather.forecast[0].tempMax}° / ${weather.forecast[0].tempMin}°`}
                    </div>
                </div>
            </div>
            <div className="grid grid-cols-4 gap-1 text-center text-xs">
                {weather.forecast.slice(1, 5).map(d => (
                    <div key={d.day} className="flex flex-col items-center gap-1">
                        <span className="uppercase font-semibold opacity-60">{d.day}</span>
                        <WeatherIcon code={d.code} className="w-5 h-5 opacity-80" />
                        <span className="font-semibold tabular-nums">{d.tempMax}° <span className="opacity-50">{d.tempMin}°</span></span>
                    </div>
                ))}
            </div>
            {events.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-sm">
                    <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-500 flex-shrink-0" />
                    <span><span className="font-bold">DWD-Warnung:</span> {events.join(', ')}</span>
                </div>
            )}
        </div>
    );
};
