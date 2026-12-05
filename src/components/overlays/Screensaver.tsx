import React, { useState, useEffect, useRef, useCallback } from 'react';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { Cloud, CloudRain, CloudSnow, Moon, CloudLightning } from 'lucide-react';
import { useConfig } from '../../contexts/ConfigContext';
import { useSecurity } from '../../contexts/SecurityContext';
import { getApiUrl } from '../../utils/api';
import { CatCareWidget } from '../widgets/CatCareWidget';

interface WeatherData {
    current: {
        temp: number;
        code: number;
    };
}

interface IcloudPhoto {
    id: string;
    url: string;
    width: number;
    height: number;
    caption?: string;
}

const getWeatherIcon = (code: number, className?: string) => {
    // Basic mapping
    if (code >= 95) return <CloudLightning className={className} />;
    if (code >= 71) return <CloudSnow className={className} />;
    if (code >= 51) return <CloudRain className={className} />;
    if (code >= 45) return <Cloud className={className} />;
    if (code >= 1) return <Cloud className={className} />;
    return <Moon className={className} />; // Night mode default
};

// --- Transition effects ---
const TRANSITION_TYPES = ['crossfade', 'slide', 'push', 'zoom', 'flip', 'blur'] as const;
type TransitionType = typeof TRANSITION_TYPES[number];

const ENTER_CLASS: Record<TransitionType, string> = {
    crossfade: 'animate-ss-crossfade-enter',
    slide: 'animate-ss-slide-enter',
    push: 'animate-ss-push-enter',
    zoom: 'animate-ss-zoom-enter',
    flip: 'animate-ss-flip-enter',
    blur: 'animate-ss-blur-enter',
};
const EXIT_CLASS: Record<TransitionType, string> = {
    crossfade: 'animate-ss-crossfade-exit',
    slide: 'animate-ss-slide-exit',
    push: 'animate-ss-push-exit',
    zoom: 'animate-ss-zoom-exit',
    flip: 'animate-ss-flip-exit',
    blur: 'animate-ss-blur-exit',
};

function pickTransition(setting: string | undefined): TransitionType {
    if (setting && setting !== 'random' && TRANSITION_TYPES.includes(setting as TransitionType)) {
        return setting as TransitionType;
    }
    return TRANSITION_TYPES[Math.floor(Math.random() * TRANSITION_TYPES.length)];
}

function shuffle<T>(input: T[]): T[] {
    const arr = [...input];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/** Resolves true once the image is downloaded and decoded, false on error/timeout. */
function preload(url: string, timeoutMs = 30000): Promise<boolean> {
    return new Promise(resolve => {
        const img = new Image();
        let done = false;
        const finish = (ok: boolean) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(ok);
        };
        const timer = setTimeout(() => finish(false), timeoutMs);
        img.onload = () => {
            if (img.decode) img.decode().then(() => finish(true), () => finish(true));
            else finish(true);
        };
        img.onerror = () => finish(false);
        img.src = url;
    });
}

export type ScreensaverMode = 'clock' | 'photos';

interface Props {
    active: boolean;
    mode: ScreensaverMode;
    onDismiss: () => void;
}

export const Screensaver: React.FC<Props> = ({ active, mode, onDismiss }) => {
    const { config } = useConfig();
    const { deviceId } = useSecurity();
    const [time, setTime] = useState(new Date());
    const [weather, setWeather] = useState<WeatherData | null>(null);
    const [noteText, setNoteText] = useState<string>(config.note?.text || '');

    // Refresh note on activation and via SSE while active
    useEffect(() => {
        if (!active) return;
        let cancelled = false;

        const load = async () => {
            try {
                const res = await fetch(`${getApiUrl()}/api/note`, {
                    headers: { 'x-device-id': deviceId }
                });
                if (res.ok && !cancelled) {
                    const data = await res.json();
                    setNoteText(data?.text || '');
                }
            } catch {}
        };
        load();

        const src = new EventSource(`${getApiUrl()}/api/stream/events`);
        src.addEventListener('note', (e: MessageEvent) => {
            try {
                const data = JSON.parse(e.data);
                if (!cancelled) setNoteText(data?.text || '');
            } catch {}
        });
        return () => {
            cancelled = true;
            src.close();
        };
    }, [active, deviceId]);

    // Photo slideshow state
    const [photoCount, setPhotoCount] = useState(0);
    const [photoError, setPhotoError] = useState<string | null>(null);
    // Current album, keyed by stable photo id. Refreshes only swap in new
    // (re-signed) URLs; the play order survives so every photo gets its turn.
    const photosByIdRef = useRef<Map<string, IcloudPhoto>>(new Map());
    const playOrderRef = useRef<string[]>([]);
    const playPosRef = useRef(0);
    // Photos whose URL failed to load; skipped until the next album refresh.
    const failedRef = useRef<Set<string>>(new Set());
    const busyRef = useRef(false);
    const transitionSettingRef = useRef(config.screensaver?.photoTransition);
    transitionSettingRef.current = config.screensaver?.photoTransition;

    // A/B swap state for transitions
    const [slotA, setSlotA] = useState<IcloudPhoto | null>(null);
    const [slotB, setSlotB] = useState<IcloudPhoto | null>(null);
    const [activeSlot, setActiveSlot] = useState<'a' | 'b'>('a');
    const activeSlotRef = useRef<'a' | 'b'>('a');
    const currentIdRef = useRef<string | null>(null);
    const [transition, setTransition] = useState<TransitionType>('crossfade');
    const [animating, setAnimating] = useState(false);

    // Clock Tick
    useEffect(() => {
        if (!active) return;
        const timer = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, [active]);

    // Simple Weather Fetch (Reusing logic lighter)
    useEffect(() => {
        if (!active || mode !== 'clock' || !config.weatherLocation) return;

        const fetchWeather = async () => {
            try {
                const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(config.weatherLocation)}&count=1&language=de&format=json`);
                const geoData = await geoRes.json();
                if (!geoData.results?.length) return;
                const { latitude, longitude } = geoData.results[0];

                const weatherRes = await fetch(
                    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`
                );
                const data = await weatherRes.json();
                setWeather({
                    current: {
                        temp: Math.round(data.current.temperature_2m),
                        code: data.current.weather_code
                    }
                });
            } catch (e) {
                console.error("Screensaver weather err", e);
            }
        };

        fetchWeather();
    }, [active, mode, config.weatherLocation]);

    // Next photo in the shuffled play order. A new round starts only after
    // every photo was shown once.
    const nextPhoto = useCallback((): IcloudPhoto | null => {
        const byId = photosByIdRef.current;
        const usable = () => [...byId.keys()].filter(id => !failedRef.current.has(id));
        for (let guard = 0; guard <= byId.size + 1; guard++) {
            if (playPosRef.current >= playOrderRef.current.length) {
                const ids = shuffle(usable());
                if (!ids.length) return null;
                // Don't open the new round with the photo that is on screen.
                if (ids.length > 1 && ids[0] === currentIdRef.current) {
                    [ids[0], ids[ids.length - 1]] = [ids[ids.length - 1], ids[0]];
                }
                playOrderRef.current = ids;
                playPosRef.current = 0;
            }
            const id = playOrderRef.current[playPosRef.current++];
            const photo = byId.get(id);
            if (photo && !failedRef.current.has(id)) return photo;
        }
        return null;
    }, []);

    // Load the next photo in the background and only switch once it is
    // decoded, so a slow or broken URL never ends up as a black slide.
    const showNext = useCallback(async (withTransition: boolean) => {
        if (busyRef.current) return;
        busyRef.current = true;
        try {
            for (let tries = 0; tries < 5; tries++) {
                const photo = nextPhoto();
                if (!photo) return;
                const ok = await preload(photo.url);
                if (!ok) {
                    failedRef.current.add(photo.id);
                    continue;
                }
                currentIdRef.current = photo.id;
                if (!withTransition) {
                    setSlotA(photo);
                    setSlotB(null);
                    activeSlotRef.current = 'a';
                    setActiveSlot('a');
                    setAnimating(false);
                    return;
                }
                setTransition(pickTransition(transitionSettingRef.current));
                setAnimating(true);
                if (activeSlotRef.current === 'a') {
                    setSlotB(photo);
                    activeSlotRef.current = 'b';
                    setActiveSlot('b');
                } else {
                    setSlotA(photo);
                    activeSlotRef.current = 'a';
                    setActiveSlot('a');
                }
                // Clear animating flag after the longest animation duration (1.5s)
                setTimeout(() => setAnimating(false), 1600);
                return;
            }
        } finally {
            busyRef.current = false;
        }
    }, [nextPhoto]);

    // Fetch photos when entering photo mode
    useEffect(() => {
        if (!active || mode !== 'photos') return;
        const url = config.screensaver?.photoAlbumUrl;
        if (!url) {
            setPhotoError('Kein iCloud-Album konfiguriert');
            return;
        }

        let cancelled = false;
        const load = async () => {
            try {
                const res = await fetch(`${getApiUrl()}/api/icloud/album?url=${encodeURIComponent(url)}`, {
                    headers: { 'x-device-id': deviceId }
                });
                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    const msg = data.details || data.error || `HTTP ${res.status}`;
                    throw new Error(msg);
                }
                const data = await res.json();
                if (cancelled) return;
                const list: IcloudPhoto[] = data.photos || [];
                const isFirstLoad = photosByIdRef.current.size === 0;
                const byId = new Map<string, IcloudPhoto>();
                for (const p of list) byId.set(p.id, p);
                photosByIdRef.current = byId;
                // Fresh URLs: give previously failed photos another chance.
                failedRef.current = new Set();
                // New photos join the rest of the current round at random
                // positions; removed ones are skipped by nextPhoto().
                const known = new Set(playOrderRef.current);
                const added = list.map(p => p.id).filter(id => !known.has(id));
                if (added.length && !isFirstLoad) {
                    const rest = playOrderRef.current.slice(playPosRef.current);
                    playOrderRef.current = [
                        ...playOrderRef.current.slice(0, playPosRef.current),
                        ...shuffle([...rest, ...added])
                    ];
                }
                setPhotoCount(list.length);
                setPhotoError(list.length ? null : 'Keine Fotos im Album');
                if (isFirstLoad && list.length) showNext(false);
            } catch (e) {
                if (cancelled) return;
                console.error('iCloud album load failed', e);
                setPhotoError(e instanceof Error ? e.message : 'Album konnte nicht geladen werden');
            }
        };
        load();

        // Re-fetch every 20 minutes so the signed URLs (≈1h TTL) stay fresh.
        const refresh = setInterval(load, 20 * 60 * 1000);
        return () => {
            cancelled = true;
            clearInterval(refresh);
        };
    }, [active, mode, config.screensaver?.photoAlbumUrl, deviceId, showNext]);

    // Slideshow tick — advance with transition
    useEffect(() => {
        if (!active || mode !== 'photos' || photoCount < 2) return;
        const intervalSec = Math.max(3, config.screensaver?.photoIntervalSeconds || 10);
        const timer = setInterval(() => showNext(true), intervalSec * 1000);
        return () => clearInterval(timer);
    }, [active, mode, photoCount, config.screensaver?.photoIntervalSeconds, showNext]);

    // A photo on screen that fails after all (e.g. URL expired): skip it.
    const handleImgError = useCallback((photo: IcloudPhoto) => {
        failedRef.current.add(photo.id);
        if (photo.id === currentIdRef.current) showNext(true);
    }, [showNext]);

    // Reset state when screensaver deactivates
    useEffect(() => {
        if (!active) {
            setSlotA(null);
            setSlotB(null);
            activeSlotRef.current = 'a';
            setActiveSlot('a');
            setAnimating(false);
            currentIdRef.current = null;
            photosByIdRef.current = new Map();
            playOrderRef.current = [];
            playPosRef.current = 0;
            failedRef.current = new Set();
            setPhotoCount(0);
        }
    }, [active]);

    if (!active) return null;

    if (mode === 'photos') {
        const currentPhoto = activeSlot === 'a' ? slotA : slotB;
        const needsPerspective = transition === 'flip';

        return (
            <div
                className="fixed inset-0 z-[9999] bg-black text-white cursor-none flex flex-col items-center justify-center select-none overflow-hidden"
                style={needsPerspective ? { perspective: '1200px' } : undefined}
                onClick={onDismiss}
                onTouchStart={onDismiss}
            >
                {/* Slot A */}
                {slotA && (
                    <img
                        key={`a-${slotA.id}`}
                        src={slotA.url}
                        alt=""
                        className={`absolute inset-0 w-full h-full object-contain ${
                            animating
                                ? activeSlot === 'a'
                                    ? ENTER_CLASS[transition]
                                    : EXIT_CLASS[transition]
                                : activeSlot === 'a'
                                    ? 'opacity-100'
                                    : 'opacity-0'
                        }`}
                        style={{ zIndex: activeSlot === 'a' ? 2 : 1 }}
                        onError={() => handleImgError(slotA)}
                        draggable={false}
                    />
                )}

                {/* Slot B */}
                {slotB && (
                    <img
                        key={`b-${slotB.id}`}
                        src={slotB.url}
                        alt=""
                        className={`absolute inset-0 w-full h-full object-contain ${
                            animating
                                ? activeSlot === 'b'
                                    ? ENTER_CLASS[transition]
                                    : EXIT_CLASS[transition]
                                : activeSlot === 'b'
                                    ? 'opacity-100'
                                    : 'opacity-0'
                        }`}
                        style={{ zIndex: activeSlot === 'b' ? 2 : 1 }}
                        onError={() => handleImgError(slotB)}
                        draggable={false}
                    />
                )}

                {/* Clock & date overlay */}
                {currentPhoto && (
                    <div className="absolute bottom-10 left-10 z-10 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] pointer-events-none">
                        <div className="text-7xl font-black tabular-nums leading-none">
                            {format(time, 'HH:mm')}
                        </div>
                        <div className="text-xl font-light mt-2 opacity-90">
                            {format(time, 'EEEE, d. MMMM', { locale: de })}
                        </div>
                    </div>
                )}

                {/* Error / loading state */}
                {!currentPhoto && (
                    <div className="text-slate-500 text-2xl z-10">
                        {photoError || 'Lade Album\u2026'}
                    </div>
                )}

                {/* Note (bottom center, subtle) */}
                {noteText && (
                    <div
                        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 max-w-[60vw] bg-yellow-300/90 text-slate-900 px-4 py-2 rounded-full shadow-xl font-semibold text-base truncate pointer-events-none"
                        title={noteText}
                    >
                        📌 {noteText}
                    </div>
                )}

                {/* Cat care icons (bottom right, small) */}
                <div
                    data-screensaver-action
                    className="absolute bottom-6 right-6 z-10"
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                >
                    <CatCareWidget variant="screensaver" />
                </div>

                {/* Hint */}
                <div className="absolute top-4 right-6 z-10 text-slate-500 text-xs">
                    Berühren zum Aufwecken
                </div>
            </div>
        );
    }

    // Default clock mode (night)
    return (
        <div
            className="fixed inset-0 z-[9999] bg-black text-white cursor-none flex flex-col items-center justify-center select-none"
            onClick={onDismiss}
            onTouchStart={onDismiss}
        >
            {/* Clock Big */}
            <div className="flex flex-col items-center justify-center animate-pulse duration-[10000ms]">
                <div className="text-[15rem] font-black tracking-tighter tabular-nums leading-none text-slate-800/80 drop-shadow-[0_0_15px_rgba(255,255,255,0.1)]">
                    {format(time, 'HH:mm')}
                </div>

                {/* Date & Weather Row */}
                <div className="flex items-center gap-12 mt-8 text-slate-500 text-4xl font-light">
                    <div>
                        {format(time, 'EEEE, d. MMMM', { locale: de })}
                    </div>

                    {weather && (
                        <div className="flex items-center gap-4 border-l border-slate-800 pl-12">
                            {getWeatherIcon(weather.current.code, "w-12 h-12")}
                            <span>{weather.current.temp}°</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Note (subtle, above hint) */}
            {noteText && (
                <div
                    className="absolute bottom-28 left-1/2 -translate-x-1/2 max-w-[70vw] text-slate-600 text-2xl font-light italic truncate pointer-events-none"
                    title={noteText}
                >
                    📌 {noteText}
                </div>
            )}

            {/* Cat care icons (bottom right, small) */}
            <div
                data-screensaver-action
                className="absolute bottom-6 right-6"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
            >
                <CatCareWidget variant="screensaver" />
            </div>

            {/* Hint */}
            <div className="absolute bottom-12 text-slate-800 text-sm">
                Berühren zum Aufwecken
            </div>
        </div>
    );
};
