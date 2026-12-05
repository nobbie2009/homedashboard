import React from 'react';
import { useOutletContext } from 'react-router-dom';
import type { LayoutOutletContext } from '../../components/layout/MainLayout';
import { useConfig } from '../../contexts/ConfigContext';
import { FlightRadarWidget } from '../../components/widgets/FlightRadarWidget';
import { CameraWidget } from '../../components/widgets/CameraWidget';
import { RainRadarWidget } from '../../components/widgets/RainRadarWidget';
import { ChoresWidget } from '../../components/widgets/ChoresWidget';
import { CountdownWidget } from '../../components/widgets/CountdownWidget';
import { MoonWidget } from '../../components/widgets/MoonWidget';
import { SonosWidget } from '../../components/widgets/SonosWidget';
import { TaschengeldWidget } from '../../components/widgets/TaschengeldWidget';
import { CatCareWidget } from '../../components/widgets/CatCareWidget';
import { ClockWidget } from '../../components/dashboard/ClockWidget';
import { WeatherWidget } from '../../components/dashboard/WeatherWidget';
import { TimelineWidget } from '../../components/dashboard/TimelineWidget';
import { NextDaysWidget } from '../../components/dashboard/NextDaysWidget';
import { normalizeLayout, packMain, SIDEBAR_WIDTH, WidgetId, Zone } from '../../components/dashboard/layout';

/**
 * Inhalt je Widget und Ort. In der dunklen Seitenleiste stehen Uhr, Wetter
 * und Katze ohne eigene Karte; im Raster bekommen sie eine.
 */
const renderWidget = (id: WidgetId, zone: Zone, catEnabled: boolean): React.ReactNode => {
    const plain = (node: React.ReactNode) => zone === 'sidebar'
        ? node
        : <div className="widget-card w-full h-full p-5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center">{node}</div>;
    switch (id) {
        case 'clock': return plain(<ClockWidget />);
        case 'weather': return plain(<WeatherWidget />);
        case 'catcare': return catEnabled ? plain(<CatCareWidget variant="header" />) : null;
        case 'radar': return <RainRadarWidget />;
        case 'today': return <TimelineWidget />;
        case 'nextDays': return <NextDaysWidget />;
        case 'chores': return <ChoresWidget />;
        case 'countdown': return <CountdownWidget />;
        case 'camera': return <CameraWidget />;
        case 'taschengeld': return <TaschengeldWidget />;
        case 'moon': return <MoonWidget />;
        case 'sonos': return <SonosWidget />;
        case 'flights': return <FlightRadarWidget />;
    }
};

/** Nachtmodus: nur Uhr, Wetter und die Termine von heute – groß und ruhig. */
const NightHome: React.FC = () => (
    <div className="h-full flex gap-6 min-h-0 text-slate-100">
        <div className="w-[38%] flex-shrink-0 flex flex-col justify-center gap-10 px-6">
            <div className="h-48"><ClockWidget /></div>
            <WeatherWidget />
        </div>
        <div className="flex-1 min-w-0 h-full"><TimelineWidget /></div>
    </div>
);

const SIDEBAR_FLEX = { s: '0 0 auto', m: '1 1 0', l: '2 1 0' } as const;

export const Home: React.FC = () => {
    const { config } = useConfig();
    const outlet = useOutletContext<LayoutOutletContext | undefined>();
    if (outlet?.night) return <NightHome />;
    const layout = normalizeLayout(config);
    const catEnabled = !!config.catCare?.enabled;
    const sidebar = layout.sidebar.filter(s => s.enabled && (s.id !== 'catcare' || catEnabled));
    const { placed, rows } = packMain(layout.main);

    return (
        <div className="h-full flex gap-4 min-h-0">
            {sidebar.length > 0 && (
                <aside
                    className="flex-shrink-0 h-full flex flex-col gap-5 rounded-2xl bg-slate-900 dark:bg-slate-800/70 text-slate-100 p-6 overflow-hidden border border-slate-800 dark:border-slate-700"
                    style={{ width: SIDEBAR_WIDTH[layout.sidebarWidth || 'normal'] }}
                >
                    {sidebar.map(s => (
                        <div key={s.id} className="min-h-0 flex overflow-hidden rounded-xl" style={{ flex: SIDEBAR_FLEX[s.size || 'm'], minHeight: s.size === 's' ? undefined : 120 }}>
                            <div className="w-full h-full">{renderWidget(s.id, 'sidebar', catEnabled)}</div>
                        </div>
                    ))}
                </aside>
            )}
            <div className="flex-1 min-w-0 h-full overflow-y-auto custom-scrollbar">
                <div
                    className="grid gap-4 h-full"
                    style={{
                        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                        gridTemplateRows: `repeat(${Math.max(rows, 1)}, minmax(150px, 1fr))`,
                    }}
                >
                    {placed.map(p => (
                        <div key={p.slot.id} className="min-w-0 min-h-0 overflow-hidden"
                            style={{ gridColumn: `${p.col + 1} / span ${p.w}`, gridRow: `${p.row + 1} / span ${p.h}` }}>
                            {renderWidget(p.slot.id, 'main', catEnabled)}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default Home;
