import React, { useEffect, useState, useCallback } from 'react';
import { Shield, Building2, Users, FileText, Settings, BarChart3, PlusCircle, CheckCircle2 } from 'lucide-react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { api, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { LoadingState } from '../components/LoadingState';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export function AdminDashboard() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const [newDept, setNewDept] = useState({ name: '', code: '', floor: 'Ground Floor', roomNumber: '', avgConsultationMinutes: 10 });
  const [newStaff, setNewStaff] = useState({ name: '', email: '', password: 'Password123!', role: 'doctor', departmentId: '', specialty: '', roomNumber: '' });

  const loadAll = useCallback(async () => {
    try {
      const [ovRes, dRes, uRes, lRes, sRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/departments'),
        api.get('/admin/users'),
        api.get('/admin/audit-logs?limit=50'),
        api.get('/admin/settings'),
      ]);
      setOverview(ovRes.data);
      setDepartments(dRes.data.departments || []);
      setUsers(uRes.data.users || []);
      setLogs(lRes.data.logs || []);
      setSettings(sRes.data.settings);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddDept = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/departments', newDept);
      showToast('Department added.', 'success');
      setNewDept({ name: '', code: '', floor: 'Ground Floor', roomNumber: '', avgConsultationMinutes: 10 });
      loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/users', newStaff);
      showToast('Staff account created.', 'success');
      setNewStaff({ name: '', email: '', password: 'Password123!', role: 'doctor', departmentId: '', specialty: '', roomNumber: '' });
      loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleToggleUser = async (id) => {
    try {
      await api.put(`/admin/users/${id}/toggle`);
      showToast('Account status updated.', 'success');
      loadAll();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/admin/settings', {
        hospitalName: settings.hospitalName,
        emergencyHelpline: settings.emergencyHelpline,
        allowWalkInRegistration: settings.allowWalkInRegistration,
        defaultWaitBufferMinutes: Number(settings.defaultWaitBufferMinutes),
      });
      setSettings(data.settings);
      showToast('Settings saved.', 'success');
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <LoadingState label="Loading admin console..." />
      </div>
    );
  }

  const chartData = {
    labels: (overview?.departmentStats || []).map((d) => d.code),
    datasets: [
      {
        label: 'Active Now',
        data: (overview?.departmentStats || []).map((d) => d.active),
        backgroundColor: '#0d9488',
        borderRadius: 8,
      },
      {
        label: 'Completed Today',
        data: (overview?.departmentStats || []).map((d) => d.completed),
        backgroundColor: '#0f172a',
        borderRadius: 8,
      },
    ],
  };

  const tabs = [
    { id: 'overview', label: 'Analytics', icon: BarChart3 },
    { id: 'departments', label: 'Departments', icon: Building2 },
    { id: 'users', label: 'Staff & Users', icon: Users },
    { id: 'logs', label: 'Audit Logs', icon: FileText },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 pb-16">
      <div className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white flex items-center justify-center">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Hospital Admin Console</h1>
            <p className="text-sm text-slate-600">Manage departments, staff accounts, live analytics, and audit logs.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              onClick={() => setTab(tb.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                tab === tb.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <tb.icon className="w-4 h-4" />
              {tb.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-5">
              <div className="text-xs font-semibold text-slate-500">Total Tokens Today</div>
              <div className="text-3xl font-extrabold text-slate-900 mt-1">{overview?.totalTokensToday ?? 0}</div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-semibold text-slate-500">Active In Queue</div>
              <div className="text-3xl font-extrabold text-brand-700 mt-1">{overview?.activeTokensNow ?? 0}</div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-semibold text-slate-500">Completed Today</div>
              <div className="text-3xl font-extrabold text-emerald-700 mt-1">{overview?.completedToday ?? 0}</div>
            </div>
            <div className="card p-5">
              <div className="text-xs font-semibold text-slate-500">Pending Emergencies</div>
              <div className="text-3xl font-extrabold text-rose-700 mt-1">{overview?.pendingEmergencies ?? 0}</div>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 card p-6 space-y-4">
              <h2 className="font-extrabold text-slate-900">Department Queue Volume ({overview?.dateKey})</h2>
              <div className="h-64">
                <Bar data={chartData} options={{ responsive: true, maintainAspectRatio: false }} />
              </div>
            </div>

            <div className="lg:col-span-5 card p-6 space-y-3">
              <h2 className="font-extrabold text-slate-900">Integration Status (Honest Reporting)</h2>
              <div className="space-y-2 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between gap-2">
                  <span className="font-semibold text-slate-700">Queue AI Engine</span>
                  <span className="text-emerald-700 font-bold text-xs">
                    {overview?.integrations?.geminiConfigured ? 'Gemini + Tools' : 'Local Verified Tools'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between gap-2">
                  <span className="font-semibold text-slate-700">openFDA Lookup</span>
                  <span className="text-emerald-700 font-bold text-xs">
                    {overview?.integrations?.openFdaLookupEnabled ? 'Enabled' : 'Local DB only'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="font-semibold text-amber-900 text-xs">SMS Gateway</div>
                  <div className="text-xs text-amber-800">{overview?.integrations?.smsProvider}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="font-semibold text-amber-900 text-xs">Email Gateway</div>
                  <div className="text-xs text-amber-800">{overview?.integrations?.emailProvider}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'departments' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddDept} className="lg:col-span-4 card p-5 space-y-3 h-fit">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <PlusCircle className="w-4 h-4 text-brand-600" /> Add Department
            </h2>
            <input required placeholder="Department Name" value={newDept.name} onChange={(e) => setNewDept({ ...newDept, name: e.target.value })} className="input-field" />
            <input required maxLength={8} placeholder="Short Code (e.g., ENT)" value={newDept.code} onChange={(e) => setNewDept({ ...newDept, code: e.target.value.toUpperCase() })} className="input-field" />
            <input required placeholder="Floor" value={newDept.floor} onChange={(e) => setNewDept({ ...newDept, floor: e.target.value })} className="input-field" />
            <input required placeholder="Room Number" value={newDept.roomNumber} onChange={(e) => setNewDept({ ...newDept, roomNumber: e.target.value })} className="input-field" />
            <input type="number" min={3} max={60} placeholder="Avg Consultation Minutes" value={newDept.avgConsultationMinutes} onChange={(e) => setNewDept({ ...newDept, avgConsultationMinutes: e.target.value })} className="input-field" />
            <button type="submit" className="btn-primary w-full">Save Department</button>
          </form>

          <div className="lg:col-span-8 card p-5 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b">
                <tr>
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2">Avg Min</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departments.map((d) => (
                  <tr key={d._id}>
                    <td className="py-3 pr-3 font-extrabold">{d.code}</td>
                    <td className="py-3 pr-3 font-semibold">{d.name}</td>
                    <td className="py-3 pr-3 text-slate-600">{d.floor}, {d.roomNumber}</td>
                    <td className="py-3">{d.avgConsultationMinutes}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handleAddStaff} className="lg:col-span-4 card p-5 space-y-3 h-fit">
            <h2 className="font-extrabold text-slate-900">Create Staff Account</h2>
            <input required placeholder="Full Name" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} className="input-field" />
            <input required type="email" placeholder="Email" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} className="input-field" />
            <input required minLength={8} placeholder="Initial Password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} className="input-field" />
            <select value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })} className="input-field">
              <option value="doctor">Doctor</option>
              <option value="nurse">Nurse</option>
              <option value="admin">Admin</option>
            </select>
            <select value={newStaff.departmentId} onChange={(e) => setNewStaff({ ...newStaff, departmentId: e.target.value })} className="input-field">
              <option value="">No specific department</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
            <button type="submit" className="btn-primary w-full">Create Account</button>
          </form>

          <div className="lg:col-span-8 card p-5 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b">
                <tr>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Dept</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 pr-3 uppercase text-xs font-bold text-slate-600">{u.role}</td>
                    <td className="py-3 pr-3 text-slate-600">{u.department?.code || '—'}</td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => handleToggleUser(u.id)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          u.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="card p-5 overflow-x-auto">
          <h2 className="font-extrabold text-slate-900 mb-3">Recent Security & Operational Audit Logs</h2>
          <table className="w-full text-xs text-left">
            <thead className="uppercase text-slate-500 border-b">
              <tr>
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l._id}>
                  <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 pr-3 font-semibold">{l.actorName} ({l.actorRole})</td>
                  <td className="py-2.5 pr-3 font-mono text-brand-800 font-bold">{l.action}</td>
                  <td className="py-2.5 text-slate-600 font-mono">{JSON.stringify(l.details || {})}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="card max-w-xl p-6 space-y-4">
          <h2 className="font-extrabold text-slate-900">Hospital System Settings</h2>
          <div>
            <label className="text-sm font-semibold text-slate-700">Hospital Name</label>
            <input
              value={settings.hospitalName}
              onChange={(e) => setSettings({ ...settings, hospitalName: e.target.value })}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-700">Emergency Helpline</label>
            <input
              value={settings.emergencyHelpline}
              onChange={(e) => setSettings({ ...settings, emergencyHelpline: e.target.value })}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-700">Default Wait-Time Buffer (minutes)</label>
            <input
              type="number"
              min={0}
              max={30}
              value={settings.defaultWaitBufferMinutes}
              onChange={(e) => setSettings({ ...settings, defaultWaitBufferMinutes: e.target.value })}
              className="input-field mt-1"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.allowWalkInRegistration}
              onChange={(e) => setSettings({ ...settings, allowWalkInRegistration: e.target.checked })}
              className="w-5 h-5 rounded accent-brand-600"
            />
            Allow Walk-in Registration at Nurse Desk
          </label>
          <button type="submit" className="btn-primary w-full">
            <CheckCircle2 className="w-4 h-4" /> Save Settings
          </button>
        </form>
      )}
    </div>
  );
}
