/**
 * Startseite als Zeitleiste: links eine Seitenleiste (Widgets untereinander),
 * rechts ein Raster mit 4 Spalten, in dem jedes Widget eine Breite (1–4) und
 * Höhe (1–4 Zeilen) hat. Reihenfolge, Sichtbarkeit und Größe kommen aus
 * config.dashboard.layout und werden in den Einstellungen gepflegt.
 */
import type { AppConfig } from '../../contexts/ConfigContext';

export type Zone = 'sidebar' | 'main';
export type SidebarSize = 's' | 'm' | 'l';

export interface WidgetSlot {
    id: WidgetId;
    enabled: boolean;
    /** Hauptbereich: Spalten (1–4) */
    w?: number;
    /** Hauptbereich: Zeilen (1–4) */
    h?: number;
    /** Seitenleiste: s = so hoch wie nötig, m = füllt mit, l = füllt doppelt */
    size?: SidebarSize;
}

export interface DashboardLayout {
    sidebar: WidgetSlot[];
    main: WidgetSlot[];
    sidebarWidth?: 'narrow' | 'normal' | 'wide';
}

export const WIDGETS = {
    clock: { label: 'Uhr & Datum', hint: 'Uhrzeit, Datum, KW, Sonnenauf- und -untergang' },
    weather: { label: 'Wetter', hint: 'Aktuell, nächste Tage, DWD-Warnungen' },
    radar: { label: 'Regenradar', hint: 'Karte mit Niederschlag' },
    catcare: { label: 'Katze', hint: 'Füttern und Katzenklo (wenn eingerichtet)' },
    today: { label: 'Heute (Zeitleiste)', hint: 'Heutige Termine mit Jetzt-Markierung und freien Zeiten' },
    nextDays: { label: 'Nächste Tage', hint: 'Termine der kommenden Tage als Karten' },
    chores: { label: 'Aufgaben', hint: 'Aufgaben der Kinder' },
    countdown: { label: 'Nächstes Ereignis', hint: 'Countdown zum nächsten markierten Termin' },
    camera: { label: 'Kamera', hint: 'Livebild der Kamera-Kachel' },
    taschengeld: { label: 'Taschengeld', hint: 'Kontostände der Kinder' },
    moon: { label: 'Mondphase', hint: 'Aktuelle Mondphase' },
    sonos: { label: 'Sonos', hint: 'Was gerade läuft' },
    flights: { label: 'Flugradar', hint: 'Flugzeuge in der Nähe' },
} as const;

export type WidgetId = keyof typeof WIDGETS;
export const WIDGET_IDS = Object.keys(WIDGETS) as WidgetId[];

export const MAIN_COLS = 4;
export const MAX_H = 4;

export const SIDEBAR_WIDTH = { narrow: 280, normal: 340, wide: 420 } as const;

export const DEFAULT_LAYOUT: DashboardLayout = {
    sidebarWidth: 'normal',
    sidebar: [
        { id: 'clock', enabled: true, size: 's' },
        { id: 'weather', enabled: true, size: 's' },
        { id: 'catcare', enabled: true, size: 's' },
        { id: 'radar', enabled: true, size: 'l' },
    ],
    main: [
        { id: 'today', enabled: true, w: 2, h: 3 },
        { id: 'chores', enabled: true, w: 1, h: 2 },
        { id: 'camera', enabled: true, w: 1, h: 2 },
        { id: 'countdown', enabled: true, w: 1, h: 1 },
        { id: 'taschengeld', enabled: true, w: 1, h: 1 },
        { id: 'nextDays', enabled: true, w: 4, h: 1 },
        { id: 'moon', enabled: false, w: 1, h: 1 },
        { id: 'sonos', enabled: false, w: 1, h: 1 },
        { id: 'flights', enabled: false, w: 1, h: 1 },
    ],
};

const clamp = (n: unknown, lo: number, hi: number, fallback: number) => {
    const v = Math.round(Number(n));
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
};

/**
 * Gespeichertes Layout bereinigen: unbekannte und doppelte Widgets raus, neue
 * Widgets ausgeschaltet hinten an. Ohne gespeichertes Layout gilt die Vorgabe,
 * wobei abgeschaltete alte Kacheln (dashboard.widgets) aus bleiben.
 */
export function normalizeLayout(config: Partial<AppConfig>): DashboardLayout {
    const saved = config.dashboard?.layout;
    let base: DashboardLayout;
    if (saved && Array.isArray(saved.sidebar) && Array.isArray(saved.main)) {
        base = { sidebar: saved.sidebar, main: saved.main, sidebarWidth: saved.sidebarWidth };
    } else {
        const old = (config.dashboard?.widgets || {}) as Record<string, boolean | undefined>;
        const legacy: Partial<Record<WidgetId, boolean>> = {
            camera: old.camera !== false,
            countdown: old.countdown !== false,
            chores: old.chores !== false,
            taschengeld: old.taschengeld !== false,
            // Mond, Sonos und Flugradar starten im neuen Layout aus (Platz),
            // lassen sich in den Einstellungen einblenden.
            moon: false,
            sonos: false,
            flights: false,
        };
        base = {
            ...DEFAULT_LAYOUT,
            main: DEFAULT_LAYOUT.main.map(s => (s.id in legacy ? { ...s, enabled: !!legacy[s.id] } : s)),
        };
    }
    const seen = new Set<WidgetId>();
    const clean = (slots: WidgetSlot[], zone: Zone): WidgetSlot[] => slots
        .filter(s => s && WIDGET_IDS.includes(s.id) && !seen.has(s.id) && seen.add(s.id))
        .map(s => zone === 'main'
            ? { id: s.id, enabled: s.enabled !== false, w: clamp(s.w, 1, MAIN_COLS, 1), h: clamp(s.h, 1, MAX_H, 1) }
            : { id: s.id, enabled: s.enabled !== false, size: (['s', 'm', 'l'] as const).includes(s.size as SidebarSize) ? s.size : 'm' });
    const sidebar = clean(base.sidebar, 'sidebar');
    const main = clean(base.main, 'main');
    for (const id of WIDGET_IDS) if (!seen.has(id)) main.push({ id, enabled: false, w: 1, h: 1 });
    const sidebarWidth = base.sidebarWidth && base.sidebarWidth in SIDEBAR_WIDTH ? base.sidebarWidth : 'normal';
    return { sidebar, main, sidebarWidth };
}

export interface Placed { slot: WidgetSlot; col: number; row: number; w: number; h: number }

/** Erste freie Stelle von oben links – dieselbe Rechnung für Startseite und Vorschau. */
export function packMain(slots: WidgetSlot[], cols = MAIN_COLS): { placed: Placed[]; rows: number } {
    const grid: boolean[][] = [];
    const free = (r: number, c: number, w: number, h: number) => {
        for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (grid[y]?.[x]) return false;
        return true;
    };
    const placed: Placed[] = [];
    for (const slot of slots.filter(s => s.enabled)) {
        const w = Math.min(cols, slot.w || 1);
        const h = slot.h || 1;
        let done = false;
        for (let r = 0; !done; r++) {
            for (let c = 0; c + w <= cols; c++) {
                if (free(r, c, w, h)) {
                    for (let y = r; y < r + h; y++) { grid[y] ||= []; for (let x = c; x < c + w; x++) grid[y][x] = true; }
                    placed.push({ slot, col: c, row: r, w, h });
                    done = true;
                    break;
                }
            }
        }
    }
    const rows = placed.reduce((m, p) => Math.max(m, p.row + p.h), 0);
    return { placed, rows };
}
