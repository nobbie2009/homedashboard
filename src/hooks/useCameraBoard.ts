import { useCallback, useEffect, useState } from 'react';
import { getApiUrl, fetchWithTimeout } from '../utils/api';
import { useSecurity } from '../contexts/SecurityContext';

export interface BoardCamera {
    entityId: string;
    /** Hochauflösende Variante für das Vollbild */
    hdEntityId: string | null;
    fallbacks?: string[];
    name: string;
    state: string;
    available: boolean;
    recording: boolean;
}

export interface BoardSwitch {
    entityId: string;
    name: string;
    state: string;
    available: boolean;
    camera: string | null;
}

export interface BoardAction {
    entityId: string;
    name: string;
    domain: string;
    available: boolean;
    critical: boolean;
    /** Was der Knopf tut (Skript-Beschreibung, eigener Text oder Vorgabe) */
    description?: string;
}

export type PtzDir = 'left' | 'right' | 'up' | 'down' | 'stop' | 'home';

export interface CameraBoardData {
    enabled: boolean;
    haConfigured: boolean;
    cameras: BoardCamera[];
    controls: {
        sirens: BoardSwitch[];
        lights: BoardSwitch[];
        actions: BoardAction[];
        ptz: Record<string, Partial<Record<PtzDir, string>>>;
        mode: { entityId: string; name: string; state: string; options: string[] } | null;
    };
    snapshotSec: number;
    /** Ausgeblendete Kacheln, zum Wieder-Einblenden */
    hiddenCameras?: { entityId: string; name: string; available: boolean }[];
    error?: string;
    updatedAt?: number;
}

export interface ActionRequest {
    entityId: string;
    op: 'on' | 'off' | 'toggle' | 'press' | 'select';
    option?: string;
    pin?: string;
}

const POLL_MS = 15_000;

export function cameraSnapshotUrl(entityId: string, deviceId: string, t: number) {
    return `${getApiUrl()}/api/cameras/snapshot/${encodeURIComponent(entityId)}?deviceId=${encodeURIComponent(deviceId)}&t=${t}`;
}

export function cameraStreamUrl(entityId: string, deviceId: string) {
    return `${getApiUrl()}/api/cameras/stream/${encodeURIComponent(entityId)}?deviceId=${encodeURIComponent(deviceId)}`;
}

/** Kameras und Bedienelemente aus Home Assistant (über das Backend). */
export function useCameraBoard() {
    const { deviceId } = useSecurity();
    const [data, setData] = useState<CameraBoardData | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (force = false) => {
        if (!deviceId) return;
        try {
            const res = await fetchWithTimeout(`${getApiUrl()}/api/cameras${force ? '?force=1' : ''}`, { headers: { 'x-device-id': deviceId } }, 25_000);
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
            setData(body);
            setError(body.error || null);
        } catch (e) {
            setError((e as Error).message);
        }
    }, [deviceId]);

    useEffect(() => {
        load();
        const t = setInterval(() => load(), POLL_MS);
        return () => clearInterval(t);
    }, [load]);

    /** Bedienelement schalten; wirft bei Fehler (z. B. „Falsche PIN“). */
    const act = useCallback(async (req: ActionRequest) => {
        const res = await fetchWithTimeout(`${getApiUrl()}/api/cameras/action`, {
            method: 'POST',
            headers: { 'x-device-id': deviceId, 'Content-Type': 'application/json' },
            body: JSON.stringify(req),
        }, 30_000);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
        setTimeout(() => load(true), 800);
        return body;
    }, [deviceId, load]);

    return { data, error, reload: load, act, deviceId };
}
