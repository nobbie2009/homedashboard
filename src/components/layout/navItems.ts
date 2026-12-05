import { LayoutDashboard, Calendar, Users, GraduationCap, ClipboardList, Home, Music, Plane, Video, Siren, Radar } from 'lucide-react';
import type { AppConfig } from '../../contexts/ConfigContext';

export type NavId = 'heute' | 'woche' | 'familie' | 'schule' | 'notizen' | 'smarthome' | 'sonos' | 'flugradar' | 'kameras' | 'notfall' | 'lage';

export interface NavItem {
    id: NavId;
    path: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    /** Ist der Bereich in den Einstellungen abgeschaltet? */
    hidden?: (c: AppConfig) => boolean;
}

export const NAV_ITEMS: NavItem[] = [
    { id: 'heute', path: '/', label: 'Heute', icon: LayoutDashboard },
    { id: 'woche', path: '/status', label: 'Woche', icon: Calendar },
    { id: 'familie', path: '/familie', label: 'Familie', icon: Users },
    { id: 'schule', path: '/school', label: 'Schule', icon: GraduationCap },
    { id: 'kameras', path: '/cameras', label: 'Kameras', icon: Video, hidden: c => c.cameraBoard?.enabled === false },
    { id: 'notizen', path: '/notes', label: 'Notizen', icon: ClipboardList },
    { id: 'smarthome', path: '/smarthome', label: 'SmartHome', icon: Home },
    { id: 'sonos', path: '/sonos', label: 'Sonos', icon: Music },
    { id: 'flugradar', path: '/flights', label: 'Flugradar', icon: Plane },
    { id: 'lage', path: '/lage', label: 'Lagekarte', icon: Radar, hidden: c => c.lage?.enabled === false },
    { id: 'notfall', path: '/notfall', label: 'Notfall', icon: Siren },
];

export const DEFAULT_PINNED: NavId[] = ['heute', 'woche', 'familie', 'schule', 'kameras'];
export const MAX_PINNED = 6;

/** Feste Reiter (Reihenfolge wie gespeichert) und der Rest für „Mehr“. */
export const splitNav = (config: AppConfig) => {
    const available = NAV_ITEMS.filter(i => !i.hidden?.(config));
    const saved = config.navigation?.pinned?.filter(id => available.some(i => i.id === id));
    let pinnedIds = saved && saved.length ? [...saved] : DEFAULT_PINNED.filter(id => available.some(i => i.id === id));
    if (!pinnedIds.includes('heute')) pinnedIds.unshift('heute');
    pinnedIds = pinnedIds.slice(0, MAX_PINNED);
    const pinned = pinnedIds.map(id => available.find(i => i.id === id)!).filter(Boolean);
    const more = available.filter(i => !pinnedIds.includes(i.id));
    return { pinned, more, available };
};
