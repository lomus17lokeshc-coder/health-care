import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, UserCheck, Stethoscope, ClipboardPlus, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiError } from '../api/client';

const DEMO_ACCOUNTS = [
  { label: 'Patient Demo', email: 'patient@carequeue.demo', role: 'patient', icon: UserCheck, color: 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100' },
  { label: 'Doctor Demo', email: 'doctor@carequeue.demo', role: 'doctor', icon: Stethoscope, color: 'text-brand-700 bg-brand-50 border-brand-200 hover:bg-brand-100' },
  { label: 'Nurse Desk Demo', email: 'nurse@carequeue.demo', role: 'nurse', icon: ClipboardPlus, color: 'text-sky-700 bg-sky-50 border-sky-200 hover:bg-sky-100' },
  { label: 'Admin Demo', email: 'admin@carequeue.demo', role: 'admin', icon: Shield, color: 'text-violet-700 bg-violet-50 border-violet-200 hover:bg-violet-100' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const routeAfterLogin = (role) => {
    const map = { patient: '/patient', doctor: '/doctor', nurse: '/nurse', admin: '/admin' };
    navigate(map[role] || '/');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Welcome back, ${user.name}!`, 'success');
      routeAfterLogin(user.role);
    } catch (err) {
      setError(getApiError(err, 'Sign in failed. Please check your email and password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoFill = async (demoEmail) => {
    setEmail(demoEmail);
    setPassword('Password123!');
    setError('');
    setSubmitting(true);
    try {
      const user = await login(demoEmail, 'Password123!');
      showToast(`Signed in to demo account: ${user.name}`, 'success');
      routeAfterLogin(user.role);
    } catch (err) {
      setError(getApiError(err, 'Demo account sign-in failed. Make sure the backend & seed ran.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 space-y-6">
      <div className="card p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-slate-900">Sign in to CareQueue</h1>
          <p className="text-sm text-slate-600">Patients, doctors, nurses, and admins sign in securely here.</p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-semibold text-slate-700">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field !pl-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="text-sm font-semibold text-slate-700">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="input-field !pl-10"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Signing in...' : 'Sign In'} <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-sm text-slate-600 text-center">
          New patient?{' '}
          <Link to="/register" className="text-brand-700 font-bold hover:underline">
            Create free account
          </Link>
        </p>
      </div>

      <div className="card p-5 space-y-3 border-dashed border-slate-300 bg-slate-50/70">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Quick Demo Login (Labelled Demo Accounts)
          </h2>
          <span className="text-[11px] font-mono text-slate-500">Pw: Password123!</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {DEMO_ACCOUNTS.map((d) => (
            <button
              key={d.email}
              type="button"
              disabled={submitting}
              onClick={() => handleDemoFill(d.email)}
              className={`flex items-center gap-2 px-3 py-3 rounded-xl border text-sm font-bold transition-colors ${d.color}`}
            >
              <d.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{d.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
