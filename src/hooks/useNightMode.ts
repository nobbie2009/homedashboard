import { useEffect, useState } from 'react';
import { useConfig } from '../contexts/ConfigContext';
import { useKiosk } from '../contexts/KioskContext';

/** Liegt die aktuelle Uhrzeit im Fenster start–end (auch über Mitternacht)? */
export const inTimeWindow = (start: string, end: string, now = new Date()): boolean => {
    const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
    const n = now.getHours() * 60 + now.getMinutes();
    const s = toMin(start), e = toMin(end);
    if (s === e) return false;
    return s > e ? (n >= s || n < e) : (n >= s && n < e);
};

/** Nach einer Berührung bleibt das Board so lange normal hell. */
const WAKE_MS = 2 * 60 * 1000;

/**
 * Nachtmodus: im eingestellten Zeitfenster wird das Board gedimmt, warm
 * eingefärbt und die Startseite auf Uhr, Termine und Wetter reduziert.
 * Eine Berührung hebt ihn für zwei Minuten auf.
 */
export function useNightMode(): boolean {
    const { config } = useConfig();
    const { lastActivity } = useKiosk();
    const cfg = config.nightMode;
    const [active, setActive] = useState(false);

    useEffect(() => {
        if (!cfg?.enabled) { setActive(false); return; }
        const check = () => {
            const inWindow = inTimeWindow(cfg.start || '21:00', cfg.end || '06:30');
            const idle = Date.now() - lastActivity.current;
            setActive(inWindow && idle > WAKE_MS);
        };
        check();
        const id = setInterval(check, 5000);
        const wake = () => setActive(false);
        window.addEventListener('pointerdown', wake, { passive: true });
        return () => { clearInterval(id); window.removeEventListener('pointerdown', wake); };
    }, [cfg?.enabled, cfg?.start, cfg?.end, lastActivity]);

    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle('night', active);
        // Nachts immer dunkel; danach den vorherigen Farbmodus wiederherstellen.
        let wasDark: boolean | null = null;
        if (active) { wasDark = root.classList.contains('dark'); root.classList.add('dark'); }
        const b = Math.min(100, Math.max(20, cfg?.brightness ?? 45));
        root.style.setProperty('--night-brightness', String(b / 100));
        return () => {
            root.classList.remove('night');
            if (wasDark === false) root.classList.remove('dark');
        };
    }, [active, cfg?.brightness]);

    return active;
}
