import { useCallback, useEffect, useState } from 'react';
import { getApiUrl, fetchWithTimeout } from '../utils/api';
import { useSecurity } from '../contexts/SecurityContext';

export interface NotfallItem { id: string; text: string; note: string | null }
export interface NotfallSection { title: string; items: NotfallItem[] }
export interface NotfallList { id: string; title: string; subtitle: string; custom: boolean; sections: NotfallSection[] }
export interface Shelter {
    id: string; name: string; kind?: string; address?: string; phone?: string;
    places?: string; pets?: boolean | null; note?: string;
}
export interface Contact { name: string; phone: string }
export type CheckedMap = Record<string, Record<string, { at: number; by: string | null }>>;

export interface AutoPrintStatus {
    enabled: boolean; vorrat: boolean; nina: boolean;
    last: { level: number; spannung: boolean; abc: boolean; at: number; reason: string | null; pending?: boolean; error?: string } | null;
}

export interface NotfallData {
    lists: NotfallList[];
    shelters: Shelter[];
    contacts: Contact[];
    checked: CheckedMap;
}

/** Notfall-Checklisten: lädt, hört auf SSE „notfall“ (Abhaken auf anderen Geräten). */
export function useNotfall() {
    const { deviceId } = useSecurity();
    const [data, setData] = useState<NotfallData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [autoPrint, setAutoPrint] = useState<AutoPrintStatus | null>(null);

    const loadAuto = useCallback(async () => {
        if (!deviceId) return;
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/notfall/autoprint`, { headers: { 'x-device-id': deviceId } });
            if (res.ok) setAutoPrint(await res.json());
        } catch { /* nur Anzeige */ }
    }, [deviceId]);
    useEffect(() => { loadAuto(); }, [loadAuto]);
    const headers = { 'x-device-id': deviceId, 'Content-Type': 'application/json' };

    const load = useCallback(async () => {
        if (!deviceId) return;
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/notfall`, { headers: { 'x-device-id': deviceId } });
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
        src.addEventListener('notfall', (e: MessageEvent) => {
            try {
                const { checked } = JSON.parse(e.data);
                setData(d => (d ? { ...d, checked } : d));
            } catch { /* ignorieren */ }
        });
        src.addEventListener('notfall-druck', () => { loadAuto(); });
        return () => src.close();
    }, [deviceId, loadAuto]);

    const post = async (path: string, body: unknown) => {
        const res = await fetchWithTimeout(`${getApiUrl()}${path}`, { method: 'POST', headers, body: JSON.stringify(body) }, 45_000);
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || `HTTP ${res.status}`);
        return out;
    };

    const toggle = async (list: string, item: string, checked: boolean) => {
        // sofort anzeigen, Server bestätigt per Antwort/SSE
        setData(d => {
            if (!d) return d;
            const m = { ...(d.checked[list] || {}) };
            if (checked) m[item] = { at: Date.now(), by: null }; else delete m[item];
            return { ...d, checked: { ...d.checked, [list]: m } };
        });
        try {
            const out = await post('/api/notfall/check', { list, item, checked });
            setData(d => (d ? { ...d, checked: out.checked } : d));
        } catch (e) {
            setError((e as Error).message);
            load();
        }
    };

    const reset = async (list: string) => {
        const out = await post('/api/notfall/reset', { list });
        setData(d => (d ? { ...d, checked: out.checked } : d));
    };

    const print = (list: string, onlyOpen: boolean) => post('/api/notfall/print', { list, onlyOpen });
    const printMappe = (): Promise<{ printed: string[] }> => post('/api/notfall/print-mappe', {});
    const printNinaTest = () => post('/api/notfall/nina-test', {});

    return { data, error, reload: load, toggle, reset, print, printMappe, printNinaTest, autoPrint };
}
