import { useCallback, useEffect, useState } from 'react';
import { getApiUrl, fetchWithTimeout } from '../utils/api';
import { useSecurity } from '../contexts/SecurityContext';

export interface FrigateEvent {
    id: string;
    camera: string;
    /** passende HA-Kamera (camera.<frigate_name>) */
    entityId: string;
    label: string;
    subLabel: string | null;
    score: number | null;
    start: number | null;
    end: number | null;
    active: boolean;
    zones: string[];
    hasSnapshot: boolean;
    hasClip: boolean;
}

export interface FrigateData {
    enabled: boolean;
    labels?: string[];
    events: FrigateEvent[];
    error?: string;
    updatedAt?: number;
}

const POLL_MS = 10_000;

export const LABELS_DE: Record<string, string> = {
    person: 'Person', car: 'Auto', motorcycle: 'Motorrad', bicycle: 'Fahrrad', dog: 'Hund', cat: 'Katze',
    bird: 'Vogel', truck: 'LKW', bus: 'Bus', package: 'Paket', license_plate: 'Kennzeichen', face: 'Gesicht',
};

export function frigateMediaUrl(id: string, kind: 'thumbnail' | 'snapshot' | 'clip', deviceId: string) {
    const file = kind === 'clip' ? 'clip.mp4' : `${kind}.jpg`;
    return `${getApiUrl()}/api/frigate/events/${encodeURIComponent(id)}/${file}?deviceId=${encodeURIComponent(deviceId)}`;
}

/** Letzte Frigate-Erkennungen (über das Backend). */
export function useFrigate(limit = 40) {
    const { deviceId } = useSecurity();
    const [data, setData] = useState<FrigateData | null>(null);

    const load = useCallback(async () => {
        if (!deviceId) return;
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/frigate/events?limit=${limit}`, { headers: { 'x-device-id': deviceId } }, 15_000);
            setData(await res.json());
        } catch (e) {
            setData(d => ({ enabled: d?.enabled ?? true, events: d?.events || [], error: (e as Error).message }));
        }
    }, [deviceId, limit]);

    useEffect(() => {
        load();
        const t = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
        return () => clearInterval(t);
    }, [load]);

    return { data, reload: load };
}
