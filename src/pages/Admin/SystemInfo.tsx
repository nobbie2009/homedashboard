import React from 'react';
import { RefreshCw, Server } from 'lucide-react';
import { getApiUrl } from '../../utils/api';
import { useSecurity } from '../../contexts/SecurityContext';
import pkg from '../../../package.json';

/** Server-Adresse, Version und „Seite neu laden“ – früher in der Kopfzeile. */
export const SystemInfo: React.FC = () => {
    const { deviceId } = useSecurity();
    const [info, setInfo] = React.useState<{ ip?: string; user?: string }>({});
    React.useEffect(() => {
        fetch(`${getApiUrl()}/api/system/ip`, { headers: { 'x-device-id': deviceId } })
            .then(r => r.json()).then(d => setInfo({ ip: d.ip, user: d.user })).catch(() => {});
    }, [deviceId]);
    return (
        <section className="ui-card p-6 flex flex-wrap items-center gap-6">
            <Server className="w-8 h-8 text-blue-400" />
            <div className="flex-1 min-w-[14rem] space-y-1">
                <div className="text-lg font-bold">Server</div>
                <div className="font-mono text-slate-600 dark:text-slate-300">{info.user ? `${info.user}@` : ''}{info.ip || '…'}</div>
                <div className="text-sm text-slate-500 dark:text-slate-400 font-mono">Version {pkg.version}-{import.meta.env.VITE_GIT_COMMIT_HASH}</div>
            </div>
            <button className="ui-btn" onClick={() => window.location.reload()}>
                <RefreshCw className="w-5 h-5" /> Seite neu laden
            </button>
        </section>
    );
};
