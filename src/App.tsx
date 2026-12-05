// import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { KioskProvider } from './contexts/KioskContext';
import { ConfigProvider } from './contexts/ConfigContext';
import { MainLayout } from './components/layout/MainLayout';
import {
    Dashboard,
    NotesBoard,
    StatusView,
    SchoolView,
    SmartHomeView,
    SonosView,
    AdminSettings,
    FlightsView,
    CamerasView,
    LageBoardView,
    NotfallView,
    PwaApp
} from './pages';

import { SecurityProvider, useSecurity } from './contexts/SecurityContext';
import AccessDenied from './pages/AccessDenied';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { DialogHost } from './components/ui/ConfirmDialog';
import FamilyView from './pages/Family/FamilyView';

function SecurityGate({ children }: { children: React.ReactNode }) {
    const { deviceStatus } = useSecurity();

    // If approved, show app
    if (deviceStatus === 'approved') {
        return <>{children}</>;
    }

    // Otherwise show Access Denied / Pending
    // We pass deviceId/Status via context, but AccessDenied uses the hook too.
    return <AccessDenied />;
}

function App() {
    return (
        <>
        <PwaUpdatePrompt />
        <DialogHost />
        <SecurityProvider>
            <ConfigProvider>
                <KioskProvider>
                    <SecurityGate>
                        <BrowserRouter>
                            <Routes>
                                <Route path="/pwa" element={<PwaApp />} />
                                <Route path="/" element={<MainLayout />}>
                                    <Route index element={<Dashboard />} />
                                    <Route path="notes" element={<NotesBoard />} />
                                    <Route path="status" element={<StatusView />} />
                                    <Route path="school" element={<SchoolView />} />
                                    <Route path="familie" element={<FamilyView />} />
                                    {/* alte Adressen führen in den Bereich Familie */}
                                    <Route path="chores" element={<Navigate to="/familie?tab=aufgaben" replace />} />
                                    <Route path="rewards" element={<Navigate to="/familie?tab=sterne" replace />} />
                                    <Route path="taschengeld" element={<Navigate to="/familie?tab=taschengeld" replace />} />
                                    <Route path="smarthome" element={<SmartHomeView />} />
                                    <Route path="sonos" element={<SonosView />} />
                                    <Route path="flights" element={<FlightsView />} />
                                    <Route path="cameras" element={<CamerasView />} />
                                    <Route path="lage" element={<LageBoardView />} />
                                    <Route path="notfall" element={<NotfallView />} />
                                    <Route path="admin" element={<AdminSettings />} />
                                    <Route path="*" element={<Navigate to="/" replace />} />
                                </Route>
                            </Routes>
                        </BrowserRouter>
                    </SecurityGate>
                </KioskProvider>
            </ConfigProvider>
        </SecurityProvider>
        </>
    );
}

export default App;
