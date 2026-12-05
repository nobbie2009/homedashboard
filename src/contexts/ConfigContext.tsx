import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
// import { checkAndRotateChores } from '../utils/choreLogic'; // Removed, moved to server

// Define configuration types
export interface Kid {
    id: string;
    name: string;
    photo?: string; // base64 or URL
    color: string;
}

export interface Chore {
    id: string;
    label: string;
    description?: string;
    icon: string; // lucide icon name
    assignedTo?: string; // kidId
    rotation: 'daily' | 'weekly' | 'none';
    difficulty?: 1 | 2 | 3; // 1=Leicht, 2=Mittel, 3=Schwer (Sterne pro Erledigung)
}

export interface RewardConfig {
    mode: 'individual' | 'shared';
    targetStars: number;
    currentReward: string;
    rewardImage?: string;
    kidStars?: Record<string, number>;
    sharedStars?: number;
}

export interface CompletionEntry {
    id: string;
    taskId: string;
    taskLabel: string;
    kidId: string;
    kidName: string;
    stars: number;
    timestamp: number;
}

export interface RotationSettings {
    interval: 'weekly' | 'daily';
    lastRotation?: number; // timestamp
}

export interface BathroomItem {
    id: string;
    label: string;
    icon: string;
    assignedTo: string;
    timeSlot: 'morning' | 'evening' | 'both';
    linkedChoreId?: string;
}

export interface BathroomSchedule {
    morningStart: string;
    morningEnd: string;
    eveningStart: string;
    eveningEnd: string;
}

export interface BathroomConfig {
    items: BathroomItem[];
    schedule: BathroomSchedule;
}

export interface HouseholdMember {
    id: string;
    name: string;
    color: string;
    photo?: string;
}

export type IntervalUnit = 'days' | 'weeks' | 'months';
export type RecurrenceMode = 'relative' | 'absolute';

export interface HouseholdRecurrence {
    mode: RecurrenceMode;
    intervalValue: number;
    intervalUnit: IntervalUnit;
    startDate?: string;
}

export interface HouseholdTask {
    id: string;
    label: string;
    icon: string;
    description?: string;
    assignedTo?: string;
    recurrence: HouseholdRecurrence;
    nextDueAt: number;
    lastCompletedAt?: number;
    lastCompletedBy?: string;
}

export interface HouseholdConfig {
    members: HouseholdMember[];
    tasks: HouseholdTask[];
}

export interface CatCareConfig {
    enabled: boolean;
    feedingTimes: string[];      // ["07:00", "18:00"]
    gracePreMinutes: number;     // Vorab-Fenster in Minuten
    litterEnabled: boolean;
    litterIntervalDays: number;
    litterTime: string;          // "HH:MM"
}

export interface NoteConfig {
    text: string;
    updatedAt: number;
    author?: string;
}

export interface AppConfig {
    weatherLocation: string;
    cameraUrl?: string; // RTSP or HTTP Stream URL
    doorbellSnapshotUrl?: string; // HTTP snapshot URL for doorbell camera (e.g. Reolink: http://USER:PASS@IP/cgi-bin/api.cgi?cmd=Snap&channel=0)
    doorbellStreamUrl?: string;   // RTSP stream URL for doorbell live view (optional)
    doorbellDurationSeconds?: number; // How long the doorbell popup stays open (default 30)
    haUrl?: string; // Home Assistant Dashboard URL
    enabledCalendars: string[];
    showSeconds: boolean;
    catCare?: CatCareConfig;
    note?: NoteConfig;
    google?: {
        selectedCalendars: string[];
        calendarColors?: Record<string, string>;
        calendarSettings?: Record<string, CalendarSettings>;
        pollInterval?: number; // Milliseconds
    };
    spotify?: {
        clientId?: string;
        clientSecret?: string;
        redirectUri?: string;
        defaultDeviceId?: string;
        defaultDeviceName?: string;
    };
    notionKey?: string;
    notionDatabaseId?: string;
    notionRefreshInterval?: number; // Minutes
    chores?: {
        kids: Kid[];
        tasks: Chore[];
        settings: RotationSettings;
    };
    bathroom?: BathroomConfig;
    household?: HouseholdConfig;
    santaRouteEnabled?: boolean;
    santaRouteAddress?: string;
    flights?: {
        /** Kompakte Flugradar-Kachel auf dem Dashboard anzeigen */
        showOnDashboard?: boolean;
        /** Eigene Koordinaten; leer = Wetter-Standort wird geokodiert */
        lat?: number;
        lon?: number;
        radiusKm?: number;
        refreshSeconds?: number;
        /** ADS-B-Quelle: 'adsb.lol' | 'adsb.fi' | 'airplanes.live' (die anderen dienen als Ersatz) */
        source?: string;
        /** Optionaler adsb.lol-Schlüssel (Header x-api-key) */
        adsbLolKey?: string;
    };
    /**
     * Sichtbarkeit der Kacheln in der unteren Dashboard-Reihe. Nicht gesetzt
     * = sichtbar, damit bestehende Installationen unverändert aussehen.
     * Die Flugradar-Kachel bleibt aus Kompatibilitätsgründen unter
     * `flights.showOnDashboard`.
     */
    dashboard?: {
        widgets?: {
            camera?: boolean;
            countdown?: boolean;
            moon?: boolean;
            chores?: boolean;
            taschengeld?: boolean;
            sonos?: boolean;
        };
    };
    screensaver?: {
        // Night mode: blackout clock screensaver between start/end
        enabled: boolean;
        start: string; // HH:mm
        end: string; // HH:mm
        // Day mode: iCloud shared album slideshow outside the night window
        photoEnabled?: boolean;
        photoAlbumUrl?: string;
        photoIdleMinutes?: number;     // How long the dashboard must be idle
        photoIntervalSeconds?: number; // How long each photo is shown
        photoTransition?: 'random' | 'crossfade' | 'slide' | 'push' | 'zoom' | 'flip' | 'blur';
    };
    weatherAlertExclusions?: string[]; // List of event codes/names to ignore (e.g., 'FROST', 'FOG')
    adminPin?: string;
    rewards?: RewardConfig;
    theme?: 'dark' | 'light' | 'auto';
    themeSchedule?: {
        darkStart: string; // HH:mm, e.g. "20:00"
        darkEnd: string;   // HH:mm, e.g. "07:00"
    };
    /** Visueller Designstil des Dashboards (unabhängig von Hell/Dunkel). */
    design?: 'classic' | 'glass' | 'family';
    /** Bluetooth-Küchendrucker am Pi (pocket-printer.service). */
    /** LAGE-Index (eigener Lage-Indikator, siehe server/lage.js) */
    lage?: LageConfig;
    /** Jarvis-Guardian aus Home Assistant (Eskalationsstufe 0–5) */
    guardian?: GuardianConfig;
    cameraBoard?: CameraBoardConfig;
    frigate?: FrigateConfig;
    notfall?: NotfallConfig;
    printer?: {
        /** Basis-URL der Pi-API; leer = http://192.168.178.178:8765 */
        url?: string;
        /** HA-Todo-Liste für den Einkaufszettel; leer = Vorgabe des Pi */
        todoEntity?: string;
        /** Überschrift des Einkaufszettels; leer = Vorgabe des Pi */
        shoppingTitle?: string;
        /** Druck-Buttons im Header anzeigen (Standard: an) */
        enabled?: boolean;
    };
}

export interface LageHaAction {
    id: string;
    label: string;
    enabled: boolean;
    /** 'service' = beliebiger HA-Dienst, 'blink' = Licht rot blinken lassen */
    type: 'service' | 'blink';
    /** z. B. "script.fritzfonturklingwlruf" */
    service?: string;
    /** JSON-Text mit Platzhaltern {titel} {text} {ansage} {stufe} */
    data?: string;
    /** nur bei type 'blink' */
    entity?: string;
    seconds?: number;
}

export interface NotfallShelter {
    id: string; name: string; kind?: string; address?: string; phone?: string;
    places?: string; pets?: boolean | null; note?: string;
}

export interface NotfallConfig {
    /** Eigener Text je Liste (abc, krieg, ausweichen); leer = Voreinstellung */
    lists?: Record<string, string>;
    /** Unterkünfte; fehlt = Voreinstellung */
    shelters?: NotfallShelter[];
    /** Notruf und Kontakte; fehlt = Voreinstellung */
    contacts?: { name: string; phone: string }[];
    /** Eigene Vorratsposten, je Zeile: Gruppe | Name | Menge | Einheit */
    vorratExtra?: string;
    /** Notfallmappe bei LAGE 2/1 oder Spannungsfall automatisch drucken (Standard: an) */
    autoPrint?: { enabled?: boolean; vorrat?: boolean; nina?: boolean };
}

export interface FrigateConfig {
    /** Frigate-URL, z. B. http://192.168.1.10:5000 (interner Port ohne Login) */
    url?: string;
    /** Nur diese Objekte zeigen (Standard: person, car) */
    labels?: string[];
    /** Frigate-Kamera → HA-Entity, falls die Namen abweichen */
    cameraMap?: Record<string, string>;
}

export interface CameraBoardConfig {
    /** Kamera-Board (Standard: an) */
    enabled?: boolean;
    /** Feste Auswahl/Reihenfolge von camera.*-Entities; leer = automatisch */
    cameras?: string[];
    /** Entities, die nie angezeigt werden (Kameras und Bedienelemente) */
    hidden?: string[];
    /** Eigene Anzeigenamen */
    names?: Record<string, string>;
    /** Weitere Entities als Bedienelement (light/switch/script/button …) */
    extraControls?: string[];
    /** Kachel-Aktualisierung in Sekunden (Standard 2) */
    snapshotSec?: number;
    /** Kameras nach Namen ausblenden, samt Sirene/Licht/PTZ (Standard: ["Aussen"]) */
    hiddenNames?: string[];
    /** Doppelte Kameras zusammenlegen: Name/Entity → Zielkamera (Standard: Generic_ONVIF-001 → Front Door) */
    merge?: Record<string, string>;
}

export interface GuardianConfig {
    /** Anzeige im Header (Standard: an) */
    enabled?: boolean;
    /** HA-Entity mit der Stufe; leer = automatisch suchen */
    entityId?: string;
    /** HA-Entity mit dem Modus (Tag/Nacht/Urlaub …); leer = automatisch suchen */
    modeEntityId?: string;
    /** Eigene Kurztexte je Stufe, falls die Entity keinen Klartext liefert */
    labels?: Record<string, string>;
}

export interface LageConfig {
    enabled?: boolean;
    /** Button „LAGE x“ im Header, öffnet die Übersicht als Popup */
    showInHeader?: boolean;
    /** Amtlicher Regionalschlüssel des Landkreises (NINA) */
    ars?: string;
    lat?: number;
    lon?: number;
    radiationRadiusKm?: number;
    radiationWarn?: number;
    radiationAlarm?: number;
    wikiArticles?: string[];
    kontext?: { id: string; label: string; from: string; to: string }[];
    /** Zusatzquellen des Lage-Boards (nur Anzeige) */
    extras?: {
        /** Quelle der Netzfrequenz (JSON, XML oder Text mit dem Hz-Wert) */
        gridUrl?: string;
        /** Umkreis für Pegelstände in km (Standard 100) */
        pegelRadiusKm?: number;
        /** Erdbeben ab dieser Magnitude (Standard 4,5) */
        quakeMinMag?: number;
    };
    manualLevel?: number | null;
    manualNote?: string;
    alarm?: {
        enabled?: boolean;
        minLevel?: number;
        cooldownHours?: number;
        popup?: boolean;
        push?: boolean;
        ha?: { enabled?: boolean; actions?: LageHaAction[] };
    };
}

export type CalendarScope = 'today' | 'weekWidget' | 'nextEvent' | 'weekView' | 'school' | 'print';

export interface CalendarSettings {
    id: string;
    color: string;
    alias: string;
    isBirthday?: boolean;
    /**
     * Sichtbarkeit pro Ansicht. Achtung, `school` verhält sich umgekehrt zu
     * den übrigen Scopes: die sind opt-out (nicht gesetzt = sichtbar), die
     * Stundenplan-Seite zeigt dagegen nur ausdrücklich markierte Kalender.
     * `print` (Terminliste für den Küchendrucker) folgt, solange nicht
     * gesetzt, der Wochenansicht.
     */
    scopes: Partial<Record<CalendarScope, boolean>>;
}

interface ConfigContextType {
    config: AppConfig;
    updateConfig: (newConfig: Partial<AppConfig>) => void;
    reloadConfig: () => Promise<void>;
}

const defaultConfig: AppConfig = {
    weatherLocation: 'Berlin',
    enabledCalendars: ['family', 'school', 'garbage'],
    showSeconds: false,
    google: { selectedCalendars: [], calendarColors: {}, calendarSettings: {} },
    notionKey: '',
    notionDatabaseId: '',
    notionRefreshInterval: 5, // Default 5 minutes
    chores: {
        kids: [
            { id: '1', name: 'Kind 1', color: 'blue' },
            { id: '2', name: 'Kind 2', color: 'pink' }
        ],
        tasks: [],
        settings: { interval: 'weekly' }
    },
    bathroom: {
        items: [],
        schedule: {
            morningStart: '06:00',
            morningEnd: '10:00',
            eveningStart: '18:00',
            eveningEnd: '22:00'
        }
    },
    household: { members: [], tasks: [] },
    santaRouteEnabled: false,
    santaRouteAddress: '',
    flights: {
        showOnDashboard: true,
        radiusKm: 60,
        refreshSeconds: 20,
        source: 'adsb.lol',
    },
    screensaver: {
        enabled: false,
        start: '22:00',
        end: '06:00',
        photoEnabled: false,
        photoAlbumUrl: '',
        photoIdleMinutes: 5,
        photoIntervalSeconds: 10
    },
    weatherAlertExclusions: [],
    adminPin: '1234',
    rewards: {
        mode: 'individual',
        targetStars: 20,
        currentReward: '',
        kidStars: {},
        sharedStars: 0
    },
    theme: 'dark',
    themeSchedule: {
        darkStart: '20:00',
        darkEnd: '07:00'
    },
    design: 'classic',
    catCare: {
        enabled: false,
        feedingTimes: ['07:00', '18:00'],
        gracePreMinutes: 120,
        litterEnabled: false,
        litterIntervalDays: 2,
        litterTime: '08:00'
    },
    note: {
        text: '',
        updatedAt: 0
    }
};

import { getApiUrl, fetchWithTimeout } from '../utils/api';

import { useSecurity } from './SecurityContext';

const CONFIG_CACHE_KEY = 'homedashboard_config_cache';

function readCachedConfig(): AppConfig {
    try {
        const raw = localStorage.getItem(CONFIG_CACHE_KEY);
        if (raw) return { ...defaultConfig, ...JSON.parse(raw) };
    } catch {
        /* ignore corrupt cache */
    }
    return defaultConfig;
}

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

export function ConfigProvider({ children }: { children: React.ReactNode }) {
    // Seed from the last cached config so the app renders real data offline
    // instead of the empty defaults while /api/config is unreachable.
    const [config, setConfig] = useState<AppConfig>(() => readCachedConfig());
    const { deviceId } = useSecurity();

    const API_URL = getApiUrl();

    // Load from Backend (also exposed as reloadConfig for pull-to-refresh)
    const loadConfig = useCallback(async () => {
        if (!deviceId) return;

        try {
            const res = await fetchWithTimeout(`${API_URL}/api/config`, {
                headers: { 'x-device-id': deviceId }
            });
            if (!res.ok) throw new Error("Failed to load config");
            const data = await res.json();
            // Determine deep merge or just shallow? Shallow for now, but ensure nested objects exist
            setConfig(prev => {
                    const merged = {
                        ...prev,
                        ...data,
                        google: { ...prev.google, ...(data.google || {}) },
                        chores: {
                            kids: data.chores?.kids || prev.chores?.kids || [],
                            tasks: data.chores?.tasks || prev.chores?.tasks || [],
                            settings: { ...prev.chores?.settings, ...(data.chores?.settings || {}) }
                        },
                        bathroom: {
                            items: data.bathroom?.items || prev.bathroom?.items || [],
                            schedule: {
                                morningStart: data.bathroom?.schedule?.morningStart || prev.bathroom?.schedule?.morningStart || '06:00',
                                morningEnd:   data.bathroom?.schedule?.morningEnd   || prev.bathroom?.schedule?.morningEnd   || '10:00',
                                eveningStart: data.bathroom?.schedule?.eveningStart || prev.bathroom?.schedule?.eveningStart || '18:00',
                                eveningEnd:   data.bathroom?.schedule?.eveningEnd   || prev.bathroom?.schedule?.eveningEnd   || '22:00'
                            }
                        },
                        household: {
                            members: data.household?.members || prev.household?.members || [],
                            tasks: data.household?.tasks || prev.household?.tasks || []
                        },
                        screensaver: {
                            enabled: data.screensaver?.enabled ?? prev.screensaver?.enabled ?? false,
                            start: data.screensaver?.start || prev.screensaver?.start || '22:00',
                            end: data.screensaver?.end || prev.screensaver?.end || '06:00',
                            photoEnabled: data.screensaver?.photoEnabled ?? prev.screensaver?.photoEnabled ?? false,
                            photoAlbumUrl: data.screensaver?.photoAlbumUrl ?? prev.screensaver?.photoAlbumUrl ?? '',
                            photoIdleMinutes: data.screensaver?.photoIdleMinutes ?? prev.screensaver?.photoIdleMinutes ?? 5,
                            photoIntervalSeconds: data.screensaver?.photoIntervalSeconds ?? prev.screensaver?.photoIntervalSeconds ?? 10
                        },
                        weatherAlertExclusions: data.weatherAlertExclusions || prev.weatherAlertExclusions || [],
                        rewards: {
                            mode: data.rewards?.mode || prev.rewards?.mode || 'individual',
                            targetStars: data.rewards?.targetStars ?? prev.rewards?.targetStars ?? 20,
                            currentReward: data.rewards?.currentReward ?? prev.rewards?.currentReward ?? '',
                            rewardImage: data.rewards?.rewardImage ?? prev.rewards?.rewardImage,
                            kidStars: data.rewards?.kidStars || prev.rewards?.kidStars || {},
                            sharedStars: data.rewards?.sharedStars ?? prev.rewards?.sharedStars ?? 0,
                        },
                        catCare: {
                            enabled: data.catCare?.enabled ?? prev.catCare?.enabled ?? false,
                            feedingTimes: data.catCare?.feedingTimes || prev.catCare?.feedingTimes || ['07:00', '18:00'],
                            gracePreMinutes: data.catCare?.gracePreMinutes ?? prev.catCare?.gracePreMinutes ?? 120,
                            litterEnabled: data.catCare?.litterEnabled ?? prev.catCare?.litterEnabled ?? false,
                            litterIntervalDays: data.catCare?.litterIntervalDays ?? prev.catCare?.litterIntervalDays ?? 2,
                            litterTime: data.catCare?.litterTime || prev.catCare?.litterTime || '08:00'
                        },
                        note: {
                            text: data.note?.text ?? prev.note?.text ?? '',
                            updatedAt: data.note?.updatedAt ?? prev.note?.updatedAt ?? 0,
                            author: data.note?.author ?? prev.note?.author
                        },
                        theme: data.theme || prev.theme || 'dark',
                        design: data.design || prev.design || 'classic'
                    };

                    // Check for Chore Rotation - MOVED TO SERVER
                    // const rotationResult = checkAndRotateChores(merged);
                    // if (rotationResult) { ... }

                    try {
                        localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(merged));
                    } catch {
                        /* quota/serialization issues are non-fatal */
                    }
                    return merged;
                });
        } catch (err) {
            console.error("Config load error:", err);
        }
    }, [deviceId, API_URL]);

    useEffect(() => {
        loadConfig();
    }, [loadConfig]);

    // Keep the note field in sync with updates broadcast from other devices
    // so that a stale note isn't re-posted when the user saves unrelated config.
    useEffect(() => {
        if (!deviceId) return;
        const src = new EventSource(`${API_URL}/api/stream/events`);
        src.addEventListener('note', (e: MessageEvent) => {
            try {
                const data = JSON.parse(e.data);
                setConfig(prev => ({ ...prev, note: data }));
            } catch {}
        });
        return () => src.close();
    }, [deviceId, API_URL]);

    const updateConfig = (newConfig: Partial<AppConfig>) => {
        setConfig((prev) => {
            const updated = { ...prev, ...newConfig };

            try {
                localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(updated));
            } catch {
                /* quota/serialization issues are non-fatal */
            }

            // Persist to backend (Debounced ideally, but simple POST for now)
            // We only send the partial update or full? 
            // Better send full updated config to be safe
            fetch(`${API_URL}/api/config`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-device-id': deviceId
                },
                body: JSON.stringify(updated)
            }).catch(e => {
                console.error("Failed to save config:", e);
                alert("Fehler beim Speichern der Konfiguration! (Größe/Netzwerk)");
            });

            return updated;
        });
    };

    return (
        <ConfigContext.Provider value={{ config, updateConfig, reloadConfig: loadConfig }}>
            {children}
        </ConfigContext.Provider>
    );
}

export function useConfig() {
    const context = useContext(ConfigContext);
    if (context === undefined) {
        throw new Error('useConfig must be used within a ConfigProvider');
    }
    return context;
}
