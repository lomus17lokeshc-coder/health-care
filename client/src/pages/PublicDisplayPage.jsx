import React, { useEffect, useState, useCallback } from 'react';
import { Tv, RefreshCw, ShieldCheck, Clock, Users } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/LoadingState';

export function PublicDisplayPage() {
  const { socket, connected } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchPublicQueue = useCallback(async () => {
    try {
      const res = await api.get('/queue/public');
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getApiError(err, 'Unable to load lobby queue display.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPublicQueue();
  }, [fetchPublicQueue]);

  useEffect(() => {
    if (!socket) return;
    const onUpdate = () => fetchPublicQueue();
    socket.on('queue:public-update', onUpdate);
    socket.on('connect', onUpdate);
    return () => {
      socket.off('queue:public-update', onUpdate);
      socket.off('connect', onUpdate);
    };
  }, [socket, fetchPublicQueue]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <LoadingState label="Loading live waiting room display..." />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="card p-5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/20 text-teal-300 flex items-center justify-center">
            <Tv className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">{data?.hospitalName || 'Hospital Lobby Queue'}</h1>
            <p className="text-xs sm:text-sm text-teal-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Privacy-Protected Display — Only token numbers are shown (zero patient names).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`px-3 py-1.5 rounded-full text-xs font-bold ${connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
            {connected ? '● LIVE SYNC' : '● RECONNECTING'}
          </span>
          <button
            onClick={fetchPublicQueue}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">{error}</div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {(data?.boards || []).map((b) => (
          <div key={b.department.id} className="card overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">{b.department.name}</h2>
                <p className="text-sm text-slate-600">
                  {b.department.floor} • {b.department.roomNumber} • {b.department.openHours}
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-slate-900 text-white text-sm font-extrabold">
                {b.department.code}
              </span>
            </div>

            <div className="p-5 grid grid-cols-3 gap-3">
              <div className="col-span-2 rounded-2xl bg-brand-600 text-white p-4 text-center">
                <div className="text-xs uppercase tracking-widest text-brand-100 font-semibold">Now Serving</div>
                <div className="text-4xl sm:text-5xl font-extrabold tracking-wider mt-1">
                  {b.currentServingToken || '—'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-100 p-4 flex flex-col items-center justify-center text-center">
                <Users className="w-5 h-5 text-slate-500 mb-1" />
                <div className="text-3xl font-extrabold text-slate-900">{b.waitingCount}</div>
                <div className="text-xs font-medium text-slate-600">Waiting</div>
              </div>
            </div>

            <div className="px-5 pb-5 space-y-2 flex-1">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Upcoming Queue</div>
              {b.publicTokens.length === 0 ? (
                <div className="py-6 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No active tokens right now.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {b.publicTokens.slice(0, 6).map((tok) => (
                    <div key={tok.tokenNumber} className="px-4 py-3 flex items-center justify-between gap-2 bg-white">
                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-lg text-slate-900 w-24">{tok.tokenNumber}</span>
                        <StatusBadge status={tok.status} />
                        {tok.priorityLevel === 'emergency' && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            PRIORITY
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {tok.estimatedWaitMinutes === 0 ? 'Now' : `~${tok.minWaitMinutes}-${tok.maxWaitMinutes}m`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-500 text-center">
        Wait times shown are live baseline estimates only. Last updated: {data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—'}
      </p>
    </div>
  );
}
