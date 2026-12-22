import React, { useEffect, useState, useCallback } from 'react';
import { ClipboardPlus, Printer, UserCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/LoadingState';

export function NurseDashboard() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { showToast } = useToast();

  const [departments, setDepartments] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState(user?.departmentId || '');
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [issuedTicket, setIssuedTicket] = useState(null);

  const [walkIn, setWalkIn] = useState({
    patientName: '',
    ageGroup: 'Adult',
    phone: '',
    staffNote: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const loadDepts = useCallback(async () => {
    const res = await api.get('/departments');
    const depts = res.data.departments || [];
    setDepartments(depts);
    if (!selectedDeptId && depts.length) {
      setSelectedDeptId(user?.departmentId || depts[0].id);
    }
  }, [selectedDeptId, user?.departmentId]);

  const loadQueue = useCallback(async () => {
    if (!selectedDeptId) return;
    try {
      const res = await api.get(`/queue/department/${selectedDeptId}`);
      setSnapshot(res.data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDeptId, showToast]);

  useEffect(() => {
    loadDepts();
  }, [loadDepts]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!socket || !selectedDeptId) return;
    socket.emit('join:department', selectedDeptId);
    const refresh = () => loadQueue();
    socket.on('queue:staff-update', refresh);
    socket.on('connect', refresh);
    return () => {
      socket.off('queue:staff-update', refresh);
      socket.off('connect', refresh);
    };
  }, [socket, selectedDeptId, loadQueue]);

  const handleWalkIn = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/queue/walk-in', {
        departmentId: selectedDeptId,
        ...walkIn,
      });
      setIssuedTicket(data.token);
      setWalkIn({ patientName: '', ageGroup: 'Adult', phone: '', staffNote: '' });
      showToast(`Walk-in token ${data.token.tokenNumber} issued!`, 'success');
      loadQueue();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async (tokenId) => {
    try {
      await api.post(`/queue/tokens/${tokenId}/status`, { status: 'Checked In' });
      showToast('Patient marked Checked In.', 'success');
      loadQueue();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleFlagEmergency = async (tok) => {
    const reason = window.prompt(`Brief urgent reason for ${tok.tokenNumber} (sent to Doctor for approval):`);
    if (!reason || reason.trim().length < 5) return;
    try {
      await api.post('/emergency', {
        tokenId: tok._id,
        departmentId: selectedDeptId,
        category: 'other',
        description: reason.trim(),
      });
      showToast(`Emergency priority review sent to doctor for ${tok.tokenNumber}.`, 'info');
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <LoadingState label="Loading nurse walk-in desk..." />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 pb-16">
      <div className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center">
            <ClipboardPlus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Nurse Walk-in & Check-In Desk</h1>
            <p className="text-sm text-slate-600">Fast token registration for OPD visitors without smartphones.</p>
          </div>
        </div>
        <select
          value={selectedDeptId}
          onChange={(e) => setSelectedDeptId(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
        >
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Walk-in Form */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleWalkIn} className="card p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">Register Walk-In Patient</h2>
            <div>
              <label className="text-sm font-semibold text-slate-700">Patient Name</label>
              <input
                required
                minLength={2}
                value={walkIn.patientName}
                onChange={(e) => setWalkIn({ ...walkIn, patientName: e.target.value })}
                placeholder="e.g., Sita Devi"
                className="input-field mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-semibold text-slate-700">Age Group</label>
                <select
                  value={walkIn.ageGroup}
                  onChange={(e) => setWalkIn({ ...walkIn, ageGroup: e.target.value })}
                  className="input-field mt-1"
                >
                  <option value="Child">Child</option>
                  <option value="Adult">Adult</option>
                  <option value="Senior">Senior (60+)</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-700">Phone (optional)</label>
                <input
                  value={walkIn.phone}
                  onChange={(e) => setWalkIn({ ...walkIn, phone: e.target.value })}
                  placeholder="Optional"
                  className="input-field mt-1"
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-700">Operational Note (optional)</label>
              <input
                maxLength={240}
                value={walkIn.staffNote}
                onChange={(e) => setWalkIn({ ...walkIn, staffNote: e.target.value })}
                placeholder="e.g., Wheelchair assistance needed"
                className="input-field mt-1"
              />
            </div>
            <button type="submit" disabled={submitting} className="btn-primary w-full">
              <ClipboardPlus className="w-4 h-4" />
              {submitting ? 'Generating Token...' : 'Issue Walk-In Token'}
            </button>
          </form>

          {issuedTicket && (
            <div className="card p-5 border-2 border-emerald-300 bg-emerald-50/40 text-center space-y-3">
              <div className="inline-flex items-center gap-1.5 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" /> Ready to Hand to Patient
              </div>
              <div className="text-4xl font-extrabold text-slate-900">{issuedTicket.tokenNumber}</div>
              <div className="text-sm text-slate-700 font-semibold">
                {issuedTicket.department?.name} ({issuedTicket.department?.roomNumber})
              </div>
              {issuedTicket.qrDataUrl && (
                <img src={issuedTicket.qrDataUrl} alt="Walk-in token QR" className="w-36 h-36 mx-auto rounded-lg border bg-white p-1" />
              )}
              <button onClick={() => window.print()} className="btn-secondary !min-h-[40px] w-full text-sm no-print">
                <Printer className="w-4 h-4" /> Print Ticket
              </button>
            </div>
          )}
        </div>

        {/* Live Desk Queue */}
        <div className="lg:col-span-7 card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-slate-900">
              {snapshot?.department?.name} Queue ({snapshot?.totalActiveCount ?? 0} Active)
            </h2>
            <span className="text-xs font-bold text-slate-500">
              Now serving: {snapshot?.currentServingToken || '—'}
            </span>
          </div>

          {(snapshot?.staffTokens || []).length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No active patients right now.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {snapshot.staffTokens.map((tok) => (
                <div key={tok._id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-lg text-slate-900">{tok.tokenNumber}</span>
                      <StatusBadge status={tok.status} />
                      {tok.priorityLevel === 'emergency' && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">PRIORITY</span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-700">
                      {tok.patientDisplayName} <span className="text-xs font-normal text-slate-500">({tok.visitType})</span>
                    </div>
                    {tok.staffNote && <div className="text-xs text-slate-500">Note: {tok.staffNote}</div>}
                  </div>
                  <div className="flex gap-2">
                    {tok.status === 'Waiting' && (
                      <button
                        onClick={() => handleCheckIn(tok._id)}
                        className="btn-secondary !min-h-[38px] !px-3 text-xs"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-sky-600" /> Check In
                      </button>
                    )}
                    {tok.priorityLevel !== 'emergency' && (
                      <button
                        onClick={() => handleFlagEmergency(tok)}
                        className="btn-secondary !min-h-[38px] !px-3 text-xs !text-rose-700 !border-rose-200 hover:!bg-rose-50"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" /> Urgent Flag
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
