import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useKiosk } from '../contexts/KioskContext';

/** exempt: Seiten, die als Dauer-Anzeige offen bleiben dürfen (z. B. Lage- und Kamera-Board). */
export function useIdleRedirect(timeoutMs: number, redirectPath: string, exempt: string[] = []) {
    const navigate = useNavigate();
    const location = useLocation();
    const { lastActivity } = useKiosk();

    useEffect(() => {
        if (location.pathname === redirectPath || exempt.includes(location.pathname)) return;

        const check = setInterval(() => {
            if (Date.now() - lastActivity.current > timeoutMs) {
                console.log("Idle timeout reached. Redirecting to home.");
                navigate(redirectPath);
            }
        }, 5000);

        return () => clearInterval(check);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname, navigate, redirectPath, timeoutMs, lastActivity, exempt.join('|')]);
}
