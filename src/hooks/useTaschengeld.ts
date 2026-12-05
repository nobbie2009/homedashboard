import { useEffect, useState } from 'react';
import { useSecurity } from '../contexts/SecurityContext';
import { getApiUrl, fetchWithTimeout } from '../utils/api';

export interface TaschengeldKind {
    id: number;
    name: string;
    bild: string;
    verfuegbar: number;
    spass: number;
    offenerEingang: number;
    gebunden: number;
    gesamt: number;
    offeneAntraege: number;
    sparziele: { name: string; bild: string; stand: number; ziel: number | null }[];
}

const POLL_MS = 60000;

/** Kontostände der Kinder aus der Taschengeld-App (über den Dashboard-Server), alle 60 s. */
export function useTaschengeld() {
    const { deviceId } = useSecurity();
    const [kinder, setKinder] = useState<TaschengeldKind[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [configured, setConfigured] = useState(true);

    useEffect(() => {
        let alive = true;
        const load = async () => {
            try {
                const res = await fetchWithTimeout(`${getApiUrl()}/api/taschengeld/uebersicht`, {
                    headers: { 'x-device-id': deviceId },
                });
                const data = await res.json().catch(() => ({}));
                if (!alive) return;
                if (res.status === 503 && data.configured === false) {
                    setConfigured(false);
                    setError(null);
                } else if (!res.ok) {
                    setConfigured(true);
                    setError(data.error || `Fehler ${res.status}`);
                } else {
                    setConfigured(true);
                    setError(null);
                    setKinder(data.kinder);
                }
            } catch (e) {
                if (alive) setError((e as Error).message);
            }
        };
        load();
        const t = setInterval(load, POLL_MS);
        return () => { alive = false; clearInterval(t); };
    }, [deviceId]);

    return { kinder, error, configured };
}
