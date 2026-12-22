import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, MapPin, ShieldCheck } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/LoadingState';

export function PatientTokenPage() {
  const { id } = useParams();
  const [token, setToken] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/queue/tokens/${id}`)
      .then((res) => setToken(res.data.token))
      .catch((err) => setError(getApiError(err, 'Could not load token ticket.')))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <LoadingState label="Preparing your QR ticket..." />
      </div>
    );
  }

  if (error || !token) {
    return (
      <div className="max-w-md mx-auto px-4 py-10 space-y-4">
        <div className="card p-6 text-center text-rose-700 font-medium">{error || 'Token not found.'}</div>
        <Link to="/patient" className="btn-secondary w-full">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8 space-y-4">
      <div className="flex items-center justify-between no-print">
        <Link to="/patient" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
        <button onClick={() => window.print()} className="btn-secondary !min-h-[40px] !px-4 text-sm">
          <Printer className="w-4 h-4" /> Print Ticket
        </button>
      </div>

      <div className="card p-6 sm:p-8 text-center space-y-5 border-2 border-slate-900/10">
        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-widest text-brand-700">
            CareQueue Digital OPD Ticket
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">{token.department?.name}</h1>
          <p className="text-sm text-slate-600 inline-flex items-center gap-1">
            <MapPin className="w-4 h-4" />
            {token.department?.floor} • {token.department?.roomNumber}
          </p>
        </div>

        <div className="py-5 rounded-2xl bg-slate-900 text-white space-y-2">
          <div className="text-xs uppercase tracking-widest text-teal-300">Token Number</div>
          <div className="text-6xl font-extrabold tracking-wider">{token.tokenNumber}</div>
          <StatusBadge status={token.status} />
        </div>

        {token.qrDataUrl && (
          <div className="flex flex-col items-center gap-2">
            <img
              src={token.qrDataUrl}
              alt={`QR code for token ${token.tokenNumber}`}
              className="w-48 h-48 rounded-xl border border-slate-200 p-2 bg-white"
            />
            <p className="text-xs text-slate-500">Show this QR ticket at the Nurse Desk when checking in.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 text-left text-xs bg-slate-50 rounded-xl p-3 border border-slate-200">
          <div>
            <span className="text-slate-500 block">Date</span>
            <span className="font-bold text-slate-900">{token.dateKey}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Patients Ahead</span>
            <span className="font-bold text-slate-900">{token.liveInfo?.patientsAhead ?? '—'}</span>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Public waiting room TVs display only {token.tokenNumber} — never your name.
        </p>
      </div>
    </div>
  );
}
