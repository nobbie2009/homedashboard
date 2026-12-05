import React, { useCallback, useEffect, useRef } from 'react';
import { useKiosk } from '../../contexts/KioskContext';

const APP_PATH = '/tg/';
const ACTIVITY_EVENTS = ['pointerdown', 'touchstart', 'keydown', 'wheel'] as const;

/** Beim Verlassen abmelden, damit niemand am Wand-Tablet angemeldet bleibt. */
function logout() {
    const url = `${APP_PATH}api/v1/logout`;
    try {
        if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
    } catch { /* Fallback unten */ }
    fetch(url, { method: 'POST', keepalive: true, credentials: 'same-origin' }).catch(() => {});
}

/**
 * Die echte Taschengeld-App, eingebettet über die nginx-Weiterleitung /tg/
 * (gleicher Ursprung). Kinder melden sich mit Bild + PIN an, Eltern mit Eltern-PIN.
 */
const TaschengeldView: React.FC = () => {
    const { lastActivity } = useKiosk();
    const frameRef = useRef<HTMLIFrameElement>(null);
    const detachRef = useRef<(() => void) | null>(null);

    // Tippen im iframe zählt als Bedienung des Dashboards (kein Sprung zu „Heute“, kein Bildschirmschoner).
    const handleLoad = useCallback(() => {
        detachRef.current?.();
        detachRef.current = null;
        try {
            const win = frameRef.current?.contentWindow;
            if (!win) return;
            const mark = () => { lastActivity.current = Date.now(); };
            ACTIVITY_EVENTS.forEach(ev => win.addEventListener(ev, mark, { passive: true }));
            detachRef.current = () => ACTIVITY_EVENTS.forEach(ev => win.removeEventListener(ev, mark));
            mark();
        } catch {
            // Nicht gleicher Ursprung (Weiterleitung fehlt): Aktivität lässt sich nicht mitlesen.
        }
    }, [lastActivity]);

    // Abmelden beim Verlassen der Seite und beim Neuladen/Schließen (Kiosk-Neustart, Reload-Knopf).
    useEffect(() => {
        window.addEventListener('pagehide', logout);
        return () => {
            window.removeEventListener('pagehide', logout);
            try { detachRef.current?.(); } catch { /* iframe schon weg */ }
            logout();
        };
    }, []);

    return (
        <div className="h-full w-full p-2">
            <iframe
                ref={frameRef}
                src={APP_PATH}
                title="Taschengeld"
                onLoad={handleLoad}
                className="w-full h-full rounded-xl border-0 bg-white"
            />
        </div>
    );
};

export default TaschengeldView;
