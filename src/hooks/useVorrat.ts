import { useCallback, useEffect, useState } from 'react';
import { getApiUrl, fetchWithTimeout } from '../utils/api';
import { useSecurity } from '../contexts/SecurityContext';

export type VorratStatus = 'ok' | 'low' | 'missing' | 'expired' | 'soon';
export interface VorratItem {
    id: string; name: string; unit: string; note: string | null; per: string;
    soll: number; have: number; mhd: string | null; at: number | null; by: string | null;
    status: VorratStatus; custom: boolean;
}
export interface VorratSettings { adults: number; kids: number; cats: number; days: number }
export interface VorratData {
    settings: VorratSettings;
    groups: { title: string; items: VorratItem[] }[];
    coverage: Record<string, number>;
    counts: { ok: number; total: number; missing: number; expired: number; soon: number };
}

/** Notvorrat: lädt, hört auf SSE „vorrat“ (Änderungen anderer Geräte). */
export function useVorrat() {
    const { deviceId } = useSecurity();
    const [data, setData] = useState<VorratData | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!deviceId) return;
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/notfall/vorrat`, { headers: { 'x-device-id': deviceId } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            setData(await res.json());
            setError(null);
        } catch (e) {
            setError((e as Error).message);
        }
    }, [deviceId]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (!deviceId) return;
        const src = new EventSource(`${getApiUrl()}/api/stream/events/${encodeURIComponent(deviceId)}`);
        src.addEventListener('vorrat', (e: MessageEvent) => {
            try { setData(JSON.parse(e.data)); } catch { /* ignorieren */ }
        });
        return () => src.close();
    }, [deviceId]);

    const post = async (path: string, body: unknown) => {
        const res = await fetchWithTimeout(`${getApiUrl()}${path}`, {
            method: 'POST', headers: { 'x-device-id': deviceId, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        }, 45_000);
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || `HTTP ${res.status}`);
        return out;
    };

    const setItem = async (id: string, patch: { have?: number; mhd?: string | null }) => {
        try {
            setData(await post('/api/notfall/vorrat/item', { id, ...patch }));
        } catch (e) {
            setError((e as Error).message);
            load();
        }
    };
    const setSettings = async (patch: Partial<VorratSettings>) => setData(await post('/api/notfall/vorrat/settings', patch));
    const print = (onlyMissing: boolean) => post('/api/notfall/vorrat/print', { onlyMissing });
    const toShopping = (): Promise<{ added: string[]; skipped: number; entity: string }> => post('/api/notfall/vorrat/shopping', {});

    return { data, error, setItem, setSettings, print, toShopping };
}
