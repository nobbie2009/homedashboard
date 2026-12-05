import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { useConfig } from '../contexts/ConfigContext';

export interface WeatherDay { day: string; tempMax: number; tempMin: number; code: number }
export interface WeatherData {
    current: { temp: number; code: number };
    forecast: WeatherDay[];
    sunrise?: string;
    sunset?: string;
}

const POLL_MS = 30 * 60 * 1000;

export const weatherDescription = (code: number) => {
    if (code >= 95) return 'Gewitter';
    if (code >= 71) return 'Schnee';
    if (code >= 61) return 'Regen';
    if (code >= 51) return 'Nieselregen';
    if (code >= 45) return 'Nebel';
    if (code >= 3) return 'Bedeckt';
    if (code >= 1) return 'Teils wolkig';
    return 'Klar';
};

// Ein gemeinsamer Abruf für alle Widgets (Uhr, Wetter), statt jeder für sich.
let shared: { key: string; at: number; data: WeatherData | null; alerts: any[]; promise?: Promise<void> } | null = null;
const listeners = new Set<() => void>();

async function load(location: string) {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=de&format=json`);
    const geo = await geoRes.json();
    if (!geo.results?.length) return { data: null, alerts: [] };
    const { latitude, longitude } = geo.results[0];
    const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto`
    );
    const d = await res.json();
    const data: WeatherData = {
        current: { temp: Math.round(d.current.temperature_2m), code: d.current.weather_code },
        forecast: d.daily.time.slice(0, 5).map((t: string, i: number) => ({
            day: new Date(t).toLocaleDateString('de-DE', { weekday: 'short' }),
            tempMax: Math.round(d.daily.temperature_2m_max[i]),
            tempMin: Math.round(d.daily.temperature_2m_min[i]),
            code: d.daily.weather_code[i],
        })),
        sunrise: d.daily.sunrise?.[0] ? format(new Date(d.daily.sunrise[0]), 'HH:mm') : undefined,
        sunset: d.daily.sunset?.[0] ? format(new Date(d.daily.sunset[0]), 'HH:mm') : undefined,
    };
    let alerts: any[] = [];
    try {
        const a = await (await fetch(`https://api.brightsky.dev/alerts?lat=${latitude}&lon=${longitude}`)).json();
        alerts = a.alerts || [];
    } catch { /* Warnungen sind optional */ }
    return { data, alerts };
}

export function useWeather() {
    const { config } = useConfig();
    const location = config.weatherLocation;
    const [, force] = useState(0);

    useEffect(() => {
        const l = () => force(n => n + 1);
        listeners.add(l);
        return () => { listeners.delete(l); };
    }, []);

    useEffect(() => {
        if (!location) return;
        const refresh = () => {
            if (shared?.promise) return;
            if (shared && shared.key === location && Date.now() - shared.at < POLL_MS - 1000) return;
            const entry = { key: location, at: Date.now(), data: shared?.key === location ? shared.data : null, alerts: shared?.key === location ? shared.alerts : [] } as NonNullable<typeof shared>;
            entry.promise = load(location)
                .then(r => { entry.data = r.data; entry.alerts = r.alerts; })
                .catch(e => console.error('Wetter konnte nicht geladen werden', e))
                .finally(() => { entry.promise = undefined; entry.at = Date.now(); listeners.forEach(f => f()); });
            shared = entry;
        };
        refresh();
        const t = setInterval(refresh, POLL_MS);
        return () => clearInterval(t);
    }, [location]);

    const exclusions = config.weatherAlertExclusions;
    const alerts = useMemo(() => {
        const ex = (exclusions || []).map(e => e.toLowerCase());
        const hit = (name: string, ...words: string[]) => words.some(w => name.includes(w));
        return (shared?.key === location ? shared.alerts : []).filter(a => {
            const n = (a.event_en || '').toLowerCase();
            if (ex.includes('frost') && hit(n, 'frost')) return false;
            if (ex.includes('fog') && hit(n, 'fog')) return false;
            if (ex.includes('wind') && hit(n, 'wind', 'storm', 'gust')) return false;
            if (ex.includes('thunderstorm') && hit(n, 'thunderstorm')) return false;
            if (ex.includes('rain') && hit(n, 'rain')) return false;
            if (ex.includes('snow') && hit(n, 'snow')) return false;
            if (ex.includes('heat') && hit(n, 'heat')) return false;
            if (ex.includes('uv') && hit(n, 'uv')) return false;
            if (ex.includes('ice') && hit(n, 'ice', 'glaze')) return false;
            return true;
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [exclusions, location, shared?.alerts]);

    const current = shared?.key === location ? shared : null;
    return { weather: current?.data ?? null, alerts, loading: !!current?.promise };
}
