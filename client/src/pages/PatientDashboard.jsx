import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode,
  Clock,
  Users,
  AlertTriangle,
  Bell,
  CheckCheck,
  MessageSquare,
  Pill,
  PlusCircle,
  XCircle,
  MapPin,
} from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/LoadingState';

const ACTIVE_STATUSES = ['Waiting', 'Checked In', 'Called', 'In Consultation'];

export function PatientDashboard() {
  const { user, t } = useAuth();
  const { socket } = useSocket();
  const { showToast } = useToast();

  const [tokens, setTokens] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(null);
  const [ageGroup, setAgeGroup] = useState('Adult');
  const [priorityModalToken, setPriorityModalToken] = useState(null);
  const [priorityForm, setPriorityForm] = useState({ category: 'urgent_pain', description: '' });
  const [sendingPriority, setSendingPriority] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [tokRes, deptRes, notifRes] = await Promise.all([
        api.get('/queue/my-tokens'),
        api.get('/departments'),
        api.get('/notifications'),
      ]);
      setTokens(tokRes.data.tokens || []);
      setDepartments(deptRes.data.departments || []);
      setNotifications(notifRes.data.notifications || []);
    } catch (err) {
      showToast(getApiError(err, 'Unable to load dashboard data.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadAll();
    const onNotif = (n) => {
      showToast(`${n.title}: ${n.message}`, 'info');
      loadAll();
    };
    socket.on('token:updated', refresh);
    socket.on('queue:public-update', refresh);
    socket.on('notification:new', onNotif);
    socket.on('connect', refresh);
    return () => {
      socket.off('token:updated', refresh);
      socket.off('queue:public-update', refresh);
      socket.off('notification:new', onNotif);
      socket.off('connect', refresh);
    };
  }, [socket, loadAll, showToast]);

  const handleGetToken = async (deptId) => {
    setGenerating(deptId);
    try {
      const { data } = await api.post('/queue/tokens', { departmentId: deptId, ageGroup });
      showToast(`Token ${data.token.tokenNumber} created!`, 'success');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setGenerating(null);
    }
  };

  const handleCancelToken = async (tokenId, tokenNumber) => {
    if (!window.confirm(`Cancel your token ${tokenNumber}?`)) return;
    try {
      await api.post(`/queue/tokens/${tokenId}/cancel`);
      showToast(`Token ${tokenNumber} cancelled.`, 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleRequestPriority = async (e) => {
    e.preventDefault();
    if (!priorityModalToken) return;
    setSendingPriority(true);
    try {
      const { data } = await api.post('/emergency', {
        tokenId: priorityModalToken.id,
        departmentId: priorityModalToken.department._id || priorityModalToken.department.id,
        category: priorityForm.category,
        description: priorityForm.description,
      });
      showToast(data.safetyMessage || 'Priority review requested.', 'info');
      setPriorityModalToken(null);
      setPriorityForm({ category: 'urgent_pain', description: '' });
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSendingPriority(false);
    }
  };

  const handleReadAll = async () => {
    try {
      await api.post('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Non-blocking
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <LoadingState />
      </div>
    );
  }

  const activeTokens = tokens.filter((tk) => ACTIVE_STATUSES.includes(tk.status));
  const historyTokens = tokens.filter((tk) => !ACTIVE_STATUSES.includes(tk.status)).slice(0, 6);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Hello, {user?.name?.split(' ')[0]}</h1>
          <p className="text-sm text-slate-600">{t.tagline}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/patient/queue-ai" className="btn-secondary !min-h-[44px]">
            <MessageSquare className="w-4 h-4 text-brand-600" /> {t.queueAiTitle}
          </Link>
          <Link to="/patient/medicine-ai" className="btn-secondary !min-h-[44px]">
            <Pill className="w-4 h-4 text-sky-600" /> {t.medicineAiTitle}
          </Link>
        </div>
      </div>

      {/* Active Token Hero Cards */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900">{t.myTokens}</h2>
        {activeTokens.length === 0 ? (
          <div className="card p-6 text-center space-y-2 border-dashed border-slate-300 bg-slate-50/70">
            <p className="font-semibold text-slate-700">{t.noActiveToken}</p>
            <p className="text-sm text-slate-500">{t.chooseDept}</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {activeTokens.map((tok) => {
              const est = tok.liveInfo?.waitEstimate;
              return (
                <div
                  key={tok.id}
                  className={`card p-5 sm:p-6 space-y-4 border-2 ${
                    tok.status === 'Called'
                      ? 'border-violet-500 bg-violet-50/40'
                      : 'border-brand-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {tok.department?.name}
                      </div>
                      <div className="text-4xl font-extrabold text-slate-900 tracking-wide mt-0.5">
                        {tok.tokenNumber}
                      </div>
                      <div className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {tok.department?.floor}, {tok.department?.roomNumber}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <StatusBadge status={tok.status} />
                      {tok.priorityLevel === 'emergency' && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          PRIORITY APPROVED
                        </span>
                      )}
                    </div>
                  </div>

                  {tok.status === 'Called' && (
                    <div className="p-3 rounded-xl bg-violet-600 text-white text-sm font-bold text-center">
                      Your token is being called NOW! Please walk to {tok.department?.roomNumber}.
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[11px] font-medium text-slate-500">Now Serving</div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {tok.liveInfo?.currentServingToken || '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[11px] font-medium text-slate-500">{t.patientsAhead}</div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {tok.liveInfo?.patientsAhead ?? '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-brand-50 border border-brand-200 p-3">
                      <div className="text-[11px] font-medium text-brand-800">{t.estWait}</div>
                      <div className="text-base font-extrabold text-brand-900">
                        {est ? (est.estimatedMinutes === 0 ? 'Now' : `~${est.minMinutes}-${est.maxMinutes}m`) : '—'}
                      </div>
                    </div>
                  </div>

                  {est?.factors?.length > 0 && (
                    <div className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 space-y-1">
                      <div className="font-semibold text-slate-700 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-brand-600" />
                        {est.confidenceLabel} ({t.estNote})
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {est.factors.slice(0, 3).map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link to={`/patient/token/${tok.id}`} className="btn-primary !min-h-[44px] flex-1">
                      <QrCode className="w-4 h-4" /> {t.viewQr}
                    </Link>
                    <button
                      onClick={() => setPriorityModalToken(tok)}
                      className="btn-secondary !min-h-[44px] !text-rose-700 !border-rose-200 hover:!bg-rose-50"
                      title="Request clinical staff priority review"
                    >
                      <AlertTriangle className="w-4 h-4" /> Priority
                    </button>
                    {['Waiting', 'Checked In', 'Called'].includes(tok.status) && (
                      <button
                        onClick={() => handleCancelToken(tok.id, tok.tokenNumber)}
                        className="btn-secondary !min-h-[44px]"
                        title="Cancel this token"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Take New Token */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">{t.getNewToken}</h2>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-600 font-medium">Age group:</span>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold"
            >
              <option value="Child">Child</option>
              <option value="Adult">Adult</option>
              <option value="Senior">Senior (60+)</option>
            </select>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {departments.map((d) => {
            const hasActiveInDept = activeTokens.some(
              (tk) => String(tk.department?._id || tk.department?.id) === String(d.id)
            );
            return (
              <div key={d.id} className="card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-extrabold">
                      {d.code}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {d.waitingCount} waiting
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 leading-snug">{d.name}</h3>
                  <p className="text-xs text-slate-500">{d.floor} • {d.roomNumber}</p>
                </div>
                <button
                  disabled={hasActiveInDept || generating === d.id}
                  onClick={() => handleGetToken(d.id)}
                  className="btn-primary !min-h-[44px] w-full text-sm"
                >
                  <PlusCircle className="w-4 h-4" />
                  {hasActiveInDept ? 'Active Token Issued' : generating === d.id ? 'Creating...' : 'Get Token'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Notifications + Recent History */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-brand-600" /> {t.notifications}
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-bold">
                  {unreadCount}
                </span>
              )}
            </h2>
            {unreadCount > 0 && (
              <button onClick={handleReadAll} className="text-xs font-semibold text-brand-700 hover:underline flex items-center gap-1">
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No alerts yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {notifications.slice(0, 8).map((n) => (
                <div
                  key={n._id}
                  className={`p-3 rounded-xl border text-sm ${
                    n.read ? 'bg-white border-slate-200' : 'bg-brand-50 border-brand-200'
                  }`}
                >
                  <div className="font-bold text-slate-900">{n.title}</div>
                  <p className="text-slate-600 text-xs mt-0.5">{n.message}</p>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {new Date(n.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card p-5 space-y-3">
          <h2 className="font-extrabold text-slate-900">Recent Token History</h2>
          {historyTokens.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No past tokens yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {historyTokens.map((h) => (
                <div key={h.id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{h.tokenNumber}</div>
                    <div className="text-xs text-slate-500">{h.department?.name} • {h.dateKey}</div>
                  </div>
                  <StatusBadge status={h.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Priority Review Request Modal */}
      {priorityModalToken && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                Request Priority Review ({priorityModalToken.tokenNumber})
              </h3>
              <p className="text-xs text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                Severe emergency (chest pain, breathing trouble, heavy bleeding)? Call 108 or go directly to the ER desk — do not wait for approval.
              </p>
            </div>
            <form onSubmit={handleRequestPriority} className="space-y-3">
              <div>
                <label className="text-sm font-semibold text-slate-700">Reason Category</label>
                <select
                  value={priorityForm.category}
                  onChange={(e) => setPriorityForm({ ...priorityForm, category: e.target.value })}
                  className="input-field mt-1"
                >
                  <option value="urgent_pain">Severe sudden pain</option>
                  <option value="breathing_difficulty">Breathing discomfort</option>
                  <option value="high_fever_child">High fever in young child</option>
                  <option value="injury_bleeding">Injury / bleeding</option>
                  <option value="elderly_distress">Elderly / weak patient distress</option>
                  <option value="other">Other urgent reason</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-700">Brief note for doctor/nurse</label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={priorityForm.description}
                  onChange={(e) => setPriorityForm({ ...priorityForm, description: e.target.value })}
                  placeholder="Describe briefly why urgent review is requested..."
                  className="input-field mt-1 !min-h-[84px]"
                />
              </div>
              <p className="text-xs text-slate-500">
                Only an authorized doctor or admin can approve queue priority changes.
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPriorityModalToken(null)} className="btn-secondary flex-1">
                  Cancel
                </button>
                <button type="submit" disabled={sendingPriority} className="btn-danger flex-1">
                  {sendingPriority ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
