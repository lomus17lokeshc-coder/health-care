import React, { useEffect, useState, useCallback } from 'react';
import { Calendar, CheckCircle2, XCircle } from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/LoadingState';

const TIME_SLOTS = ['09:00 AM - 10:00 AM', '10:00 AM - 11:00 AM', '11:00 AM - 12:00 PM', '01:00 PM - 02:00 PM', '02:00 PM - 03:00 PM'];

export function AppointmentsPage() {
  const { showToast } = useToast();
  const [departments, setDepartments] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    departmentId: '',
    scheduledDate: todayStr,
    timeSlot: TIME_SLOTS[0],
    reasonBrief: '',
  });

  const load = useCallback(async () => {
    try {
      const [deptRes, apptRes] = await Promise.all([api.get('/departments'), api.get('/appointments/my')]);
      const depts = deptRes.data.departments || [];
      setDepartments(depts);
      setAppointments(apptRes.data.appointments || []);
      if (depts.length && !form.departmentId) {
        setForm((prev) => ({ ...prev, departmentId: depts[0].id }));
      }
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, form.departmentId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBook = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/appointments', form);
      showToast('Appointment booked successfully!', 'success');
      setForm((prev) => ({ ...prev, reasonBrief: '' }));
      await load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async (id) => {
    try {
      const { data } = await api.post(`/appointments/${id}/check-in`);
      showToast(`Checked in! Your token is ${data.tokenNumber}.`, 'success');
      await load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this appointment?')) return;
    try {
      await api.post(`/appointments/${id}/cancel`);
      showToast('Appointment cancelled.', 'info');
      await load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <LoadingState />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 card p-6 space-y-4 h-fit">
        <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-brand-600" /> Book Appointment
        </h1>
        <form onSubmit={handleBook} className="space-y-4">
          <div>
            <label className="text-sm font-semibold text-slate-700">Department</label>
            <select
              required
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="input-field mt-1"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-700">Preferred Date</label>
            <input
              type="date"
              required
              min={todayStr}
              value={form.scheduledDate}
              onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-700">Time Slot</label>
            <select
              value={form.timeSlot}
              onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
              className="input-field mt-1"
            >
              {TIME_SLOTS.map((slot) => (
                <option key={slot} value={slot}>{slot}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-700">Brief reason (optional)</label>
            <input
              maxLength={160}
              value={form.reasonBrief}
              onChange={(e) => setForm({ ...form, reasonBrief: e.target.value })}
              placeholder="e.g., Routine BP checkup"
              className="input-field mt-1"
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Booking...' : 'Confirm Appointment'}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 card p-6 space-y-4">
        <h2 className="text-xl font-extrabold text-slate-900">My Appointments</h2>
        {appointments.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No appointments booked yet.</p>
        ) : (
          <div className="space-y-3">
            {appointments.map((a) => (
              <div key={a._id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold text-slate-900">{a.departmentId?.name}</div>
                  <div className="text-xs text-slate-600">{a.scheduledDate} • {a.timeSlot}</div>
                  <div className="flex items-center gap-2 pt-1">
                    <StatusBadge status={a.status} />
                    {a.tokenId?.tokenNumber && (
                      <span className="text-xs font-extrabold text-brand-800 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                        Token: {a.tokenId.tokenNumber}
                      </span>
                    )}
                  </div>
                </div>
                {a.status === 'Booked' && (
                  <div className="flex gap-2">
                    {a.scheduledDate === todayStr && (
                      <button onClick={() => handleCheckIn(a._id)} className="btn-primary !min-h-[40px] !px-3.5 text-xs">
                        <CheckCircle2 className="w-4 h-4" /> Check In Now
                      </button>
                    )}
                    <button onClick={() => handleCancel(a._id)} className="btn-secondary !min-h-[40px] !px-3 text-xs">
                      <XCircle className="w-4 h-4" /> Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
