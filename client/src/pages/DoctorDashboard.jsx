import React, { useEffect, useState, useCallback } from 'react';
import {
  Stethoscope,
  Megaphone,
  PlayCircle,
  CheckCircle2,
  SkipForward,
  AlertTriangle,
  Check,
  X,
} from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/LoadingState';

export function DoctorDashboard() {
  const { user, setUser } = useAuth();
  const { socket } = useSocket();
  const { showToast } = useToast();

  const [departments, setDepartments] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState(user?.departmentId || '');
  const [snapshot, setSnapshot] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');

  const loadDepts = useCallback(async () => {
    const res = await api.get('/departments');
    const depts = res.data.departments || [];
    setDepartments(depts);
    if (!selectedDeptId && depts.length) {
      setSelectedDeptId(user?.departmentId || depts[0].id);
    }
  }, [selectedDeptId, user?.departmentId]);

  const loadQueueAndEmergency = useCallback(async () => {
    if (!selectedDeptId) return;
    try {
      const [qRes, emRes] = await Promise.all([
        api.get(`/queue/department/${selectedDeptId}`),
        api.get('/emergency?status=Pending'),
      ]);
      setSnapshot(qRes.data);
      setEmergencies(emRes.data.requests || []);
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
    loadQueueAndEmergency();
  }, [loadQueueAndEmergency]);

  useEffect(() => {
    if (!socket || !selectedDeptId) return;
    socket.emit('join:department', selectedDeptId);
    const refresh = () => loadQueueAndEmergency();
    socket.on('queue:staff-update', refresh);
    socket.on('emergency:update', refresh);
    socket.on('connect', refresh);
    return () => {
      socket.off('queue:staff-update', refresh);
      socket.off('emergency:update', refresh);
      socket.off('connect', refresh);
    };
  }, [socket, selectedDeptId, loadQueueAndEmergency]);

  const handleAvailability = async (availabilityStatus) => {
    try {
      const { data } = await api.put('/queue/doctor/availability', { availabilityStatus });
      setUser(data.user);
      showToast(`Status updated to ${availabilityStatus}.`, 'success');
      loadQueueAndEmergency();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleCallNext = async () => {
    setBusyAction('call-next');
    try {
      const { data } = await api.post(`/queue/department/${selectedDeptId}/call-next`);
      showToast(`Called token ${data.calledToken.tokenNumber}!`, 'success');
      setSnapshot((prev) => ({ ...prev, ...data.snapshot }));
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleStatusChange = async (tokenId, status) => {
    setBusyAction(tokenId);
    try {
      await api.post(`/queue/tokens/${tokenId}/status`, { status });
      showToast(`Token marked as ${status}.`, 'success');
      loadQueueAndEmergency();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleReviewEmergency = async (reqId, decision) => {
    setBusyAction(reqId);
    try {
      await api.post(`/emergency/${reqId}/review`, {
        decision,
        reviewNote: decision === 'Approved' ? 'Authorized by doctor for priority consultation.' : 'Reviewed — standard queue maintained.',
      });
      showToast(`Priority request ${decision.toLowerCase()}.`, decision === 'Approved' ? 'success' : 'info');
      loadQueueAndEmergency();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <LoadingState label="Loading doctor queue desk..." />
      </div>
    );
  }

  const activeTokens = snapshot?.staffTokens || [];
  const current = activeTokens.find((t) => ['In Consultation', 'Called'].includes(t.status));

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 pb-16">
      <div className="card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{user?.name}</h1>
            <p className="text-sm text-slate-600">{snapshot?.department?.name} • {snapshot?.department?.roomNumber}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          {user?.role === 'doctor' && (
            <select
              value={user.availabilityStatus || 'Available'}
              onChange={(e) => handleAvailability(e.target.value)}
              className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm font-bold"
            >
              <option value="Available">● Available</option>
              <option value="Busy">● Busy</option>
              <option value="Break">● On Break</option>
              <option value="Offline">● Offline</option>
            </select>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="text-xs font-semibold text-slate-500">Now Serving</div>
          <div className="text-3xl font-extrabold text-brand-700 mt-1">{snapshot?.currentServingToken || '—'}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold text-slate-500">Waiting</div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">{snapshot?.waitingCount ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold text-slate-500">Completed Today</div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">{snapshot?.completedTodayCount ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold text-slate-500">Pending Priority Reviews</div>
          <div className="text-3xl font-extrabold text-rose-700 mt-1">{emergencies.length}</div>
        </div>
      </div>

      {/* Emergency Authorization Queue */}
      {emergencies.length > 0 && (
        <div className="card p-5 border-2 border-rose-300 bg-rose-50/40 space-y-3">
          <h2 className="font-extrabold text-rose-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> Pending Priority Review Requests (Authorized Clinical Decision Required)
          </h2>
          <div className="space-y-2.5">
            {emergencies.map((em) => (
              <div key={em._id} className="bg-white rounded-xl border border-rose-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900">{em.tokenId?.tokenNumber || 'Walk-in'}</span>
                    <span className="text-sm font-semibold text-slate-700">({em.patientNamePrivate})</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                      {em.category.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">{em.description}</p>
                  <p className="text-xs text-slate-400">Requested by: {em.requestedBy?.name} ({em.requestedBy?.role})</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    disabled={busyAction === em._id}
                    onClick={() => handleReviewEmergency(em._id, 'Approved')}
                    className="btn-danger !min-h-[40px] !px-3.5 text-xs"
                  >
                    <Check className="w-4 h-4" /> Approve Priority
                  </button>
                  <button
                    disabled={busyAction === em._id}
                    onClick={() => handleReviewEmergency(em._id, 'Rejected')}
                    className="btn-secondary !min-h-[40px] !px-3.5 text-xs"
                  >
                    <X className="w-4 h-4" /> Keep Normal
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Active Patient Control */}
        <div className="lg:col-span-5 card p-6 space-y-5 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-slate-900">Consultation Control</h2>
            <button
              disabled={busyAction === 'call-next' || (snapshot?.waitingCount ?? 0) === 0}
              onClick={handleCallNext}
              className="btn-primary !min-h-[44px] !px-4 text-sm"
            >
              <Megaphone className="w-4 h-4" /> Call Next Patient
            </button>
          </div>

          {current ? (
            <div className="rounded-2xl bg-slate-900 text-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-widest text-teal-300 font-bold">Active Patient</span>
                <StatusBadge status={current.status} />
              </div>
              <div>
                <div className="text-5xl font-extrabold tracking-wider">{current.tokenNumber}</div>
                <div className="text-slate-300 font-semibold mt-1">{current.patientDisplayName}</div>
                <div className="text-xs text-slate-400">
                  Age Group: {current.patientAgeGroup} • Visit: {current.visitType}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {current.status === 'Called' && (
                  <button
                    disabled={busyAction === current._id}
                    onClick={() => handleStatusChange(current._id, 'In Consultation')}
                    className="btn-primary !bg-teal-500 hover:!bg-teal-400 !text-slate-950"
                  >
                    <PlayCircle className="w-4 h-4" /> Start Consultation
                  </button>
                )}
                <button
                  disabled={busyAction === current._id}
                  onClick={() => handleStatusChange(current._id, 'Completed')}
                  className="btn-primary !bg-emerald-500 hover:!bg-emerald-400 !text-slate-950"
                >
                  <CheckCircle2 className="w-4 h-4" /> Mark Complete
                </button>
                <button
                  disabled={busyAction === current._id}
                  onClick={() => handleStatusChange(current._id, 'Skipped')}
                  className="btn-secondary !bg-white/10 !border-white/20 !text-white hover:!bg-white/20"
                >
                  <SkipForward className="w-4 h-4" /> Absent / Skip
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center space-y-2">
              <p className="font-semibold text-slate-700">No patient currently called.</p>
              <p className="text-xs text-slate-500">Click "Call Next Patient" to bring the next token in queue.</p>
            </div>
          )}
        </div>

        {/* Live Queue Table */}
        <div className="lg:col-span-7 card p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900">Department Queue</h2>
          {activeTokens.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No active patients waiting in this department.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 pr-3">Token</th>
                    <th className="py-2 pr-3">Patient (Staff Only)</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeTokens.map((tok) => (
                    <tr key={tok._id}>
                      <td className="py-3 pr-3 font-extrabold text-slate-900 whitespace-nowrap">
                        {tok.tokenNumber}
                        {tok.priorityLevel === 'emergency' && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                            PRIORITY
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-800">{tok.patientDisplayName}</div>
                        <div className="text-xs text-slate-500">{tok.visitType} • Est. ~{tok.waitEstimate?.estimatedMinutes ?? 0}m</div>
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={tok.status} />
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          {['Waiting', 'Checked In'].includes(tok.status) && (
                            <button
                              disabled={busyAction === tok._id}
                              onClick={() => handleStatusChange(tok._id, 'Called')}
                              className="px-2.5 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-800 text-xs font-bold"
                            >
                              Call
                            </button>
                          )}
                          {tok.status === 'Called' && (
                            <button
                              disabled={busyAction === tok._id}
                              onClick={() => handleStatusChange(tok._id, 'In Consultation')}
                              className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold"
                            >
                              Start
                            </button>
                          )}
                          <button
                            disabled={busyAction === tok._id}
                            onClick={() => handleStatusChange(tok._id, 'Completed')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
                          >
                            Done
                          </button>
                          <button
                            disabled={busyAction === tok._id}
                            onClick={() => handleStatusChange(tok._id, 'Skipped')}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                          >
                            Skip
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
