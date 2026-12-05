import React, { useEffect, useState } from 'react';
import { PiggyBank } from 'lucide-react';
import { useSecurity } from '../../contexts/SecurityContext';
import { getApiUrl, fetchWithTimeout } from '../../utils/api';

const inputClass = "bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 w-full focus:outline-none focus:border-blue-500";

interface Status { url: string; configured: boolean; fromEnv: boolean }

/** Adresse und API-Schlüssel der Taschengeld-App. Der Schlüssel bleibt auf dem Server. */
const TaschengeldAdmin: React.FC = () => {
    const { deviceId } = useSecurity();
    const [status, setStatus] = useState<Status | null>(null);
    const [url, setUrl] = useState('');
    const [key, setKey] = useState('');
    const [msg, setMsg] = useState('');
    const headers = { 'x-device-id': deviceId, 'Content-Type': 'application/json' };

    useEffect(() => {
        fetchWithTimeout(`${getApiUrl()}/api/taschengeld/zugang`, { headers })
            .then(r => r.json()).then((s: Status) => { setStatus(s); setUrl(s.url); })
            .catch(() => setMsg('Status konnte nicht geladen werden.'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const save = async () => {
        setMsg('Speichere…');
        try {
            const r = await fetchWithTimeout(`${getApiUrl()}/api/taschengeld/zugang`, {
                method: 'POST', headers, body: JSON.stringify({ url, key }),
            });
            const s = await r.json();
            if (!r.ok) throw new Error(s.error || `Fehler ${r.status}`);
            setStatus(s); setKey(''); setMsg('Gespeichert.');
        } catch (e) { setMsg(`Fehler: ${(e as Error).message}`); }
    };

    const test = async () => {
        setMsg('Teste…');
        try {
            const r = await fetchWithTimeout(`${getApiUrl()}/api/taschengeld/uebersicht`, { headers }, 15000);
            const d = await r.json().catch(() => ({}));
            if (r.ok) setMsg(`Verbindung ok: ${d.kinder.length} Kind(er) gefunden.`);
            else if (d.configured === false) setMsg('Noch nicht eingerichtet.');
            else setMsg(`Fehler: ${d.error || r.status}`);
        } catch (e) { setMsg(`Fehler: ${(e as Error).message}`); }
    };

    return (
        <section>
            <h3 className="text-xl font-semibold text-slate-600 dark:text-slate-300 mb-4 flex items-center gap-2">
                <PiggyBank className="w-5 h-5" /> Taschengeld
            </h3>
            <div className="space-y-4 max-w-md">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    Die Kachel auf „Heute“ liest die Kontostände mit einem API-Schlüssel. Den erzeugst du in der
                    Taschengeld-App im Elternbereich unter „Integrationen“. Der Menüpunkt „Taschengeld“ zeigt die App
                    selbst über /taschengeld/ (Weiterleitung in nginx.conf).
                </p>
                <p className="text-sm font-medium">
                    Status: {status ? (status.configured ? (status.fromEnv ? 'eingerichtet (aus .env)' : 'eingerichtet') : 'nicht eingerichtet') : '…'}
                </p>
                <div>
                    <label className="block text-sm text-slate-500 dark:text-slate-400 mb-1">Adresse der App</label>
                    <input type="text" value={url} onChange={e => setUrl(e.target.value)} placeholder="http://192.168.178.183:3000" className={inputClass} />
                </div>
                <div>
                    <label className="block text-sm text-slate-500 dark:text-slate-400 mb-1">API-Schlüssel (leer lassen = unverändert)</label>
                    <input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="tg_…" autoComplete="off" className={inputClass} />
                </div>
                <div className="flex gap-3">
                    <button onClick={save} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold">Speichern</button>
                    <button onClick={test} className="px-4 py-2 rounded-lg bg-slate-300 dark:bg-slate-700 font-bold">Testen</button>
                </div>
                {msg && <p className="text-sm text-slate-600 dark:text-slate-300">{msg}</p>}
            </div>
        </section>
    );
};

export default TaschengeldAdmin;
