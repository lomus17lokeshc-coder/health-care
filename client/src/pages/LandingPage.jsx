import React from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode,
  Tv,
  ShieldCheck,
  Clock,
  Pill,
  MessageSquare,
  ArrowRight,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { user, t } = useAuth();

  const homeByRole = {
    patient: '/patient',
    doctor: '/doctor',
    nurse: '/nurse',
    admin: '/admin',
  };

  return (
    <div className="space-y-12 pb-16">
      <section className="bg-gradient-to-b from-brand-50/80 via-white to-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-100 text-brand-900 text-xs font-bold">
              <ShieldCheck className="w-4 h-4" />
              Privacy-First • No Aadhaar Needed • EN / हिन्दी / తెలుగు
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 leading-tight tracking-tight">
              {t.heroTitle}
            </h1>
            <p className="text-lg text-slate-600 max-w-2xl leading-relaxed">
              {t.heroSub}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              {user ? (
                <Link to={homeByRole[user.role] || '/patient'} className="btn-primary text-base !px-7">
                  Open My Dashboard <ArrowRight className="w-5 h-5" />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn-primary text-base !px-7">
                    <QrCode className="w-5 h-5" /> {t.getStarted}
                  </Link>
                  <Link to="/display" className="btn-secondary text-base !px-6">
                    <Tv className="w-5 h-5" /> {t.viewLobby}
                  </Link>
                </>
              )}
            </div>
            <p className="text-sm text-slate-500">
              Hospital staff?{' '}
              <Link to="/login" className="text-brand-700 font-semibold hover:underline">
                {t.staffLogin} →
              </Link>
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="card p-6 sm:p-8 space-y-5 border-brand-200 shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Sample Public Token Card
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                  Live Demo Preview
                </span>
              </div>
              <div className="text-center py-5 rounded-2xl bg-slate-900 text-white space-y-1">
                <div className="text-xs uppercase tracking-widest text-teal-300 font-semibold">
                  General Medicine • Room 101
                </div>
                <div className="text-5xl font-extrabold tracking-wider">GEN-005</div>
                <div className="text-sm text-slate-300">No name displayed publicly</div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-center">
                  <div className="text-xs font-medium text-slate-500">{t.patientsAhead}</div>
                  <div className="text-2xl font-extrabold text-slate-900">2</div>
                </div>
                <div className="rounded-xl bg-brand-50 border border-brand-200 p-3 text-center">
                  <div className="text-xs font-medium text-brand-800">{t.estWait}</div>
                  <div className="text-2xl font-extrabold text-brand-900">~12–20 min</div>
                </div>
              </div>
              <p className="text-xs text-slate-500 text-center">
                {t.estNote}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Built for Busy Govt OPDs & Family Clinics
          </h2>
          <p className="text-slate-600">
            Simple enough for first-time smartphone users, complete enough for doctors, nurses, and hospital administrators.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {[
            {
              icon: QrCode,
              title: 'Instant Digital & Walk-In Tokens',
              desc: 'Patients book from their phone OR nurses print walk-in tokens in seconds. Race-condition-safe atomic numbering prevents duplicate tickets.',
            },
            {
              icon: Clock,
              title: 'Honest Live Wait-Time Ranges',
              desc: 'Transparent estimates blended with real consultation durations and active doctor counts — never fake guaranteed times.',
            },
            {
              icon: ShieldCheck,
              title: 'Strict Patient Privacy',
              desc: 'Public lobby TVs show only token numbers like GEN-004. Names, phone numbers, and priority reasons stay strictly behind staff login.',
            },
            {
              icon: MessageSquare,
              title: 'Verified Queue AI Assistant',
              desc: 'Ask "Where am I in the queue?" or "Is my doctor available?" Answers come directly from live authenticated database tools.',
            },
            {
              icon: Pill,
              title: 'Safe Medicine Info AI',
              desc: 'Type a medicine name or scan its strip photo with OCR. Verified against public drug references — never diagnoses or gives personal dosages.',
            },
            {
              icon: Stethoscope,
              title: 'Doctor-Controlled Priority',
              desc: 'Anyone can flag an urgent case, but only authorized doctors/admins can approve priority changes, with full audit logging.',
            },
          ].map((f) => (
            <div key={f.title} className="card p-6 space-y-3 hover:border-brand-300 transition-colors">
              <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900 text-lg">{f.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4">
        <div className="card p-6 sm:p-8 bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-teal-300 text-xs font-bold uppercase tracking-wider">
              <Users className="w-4 h-4" /> For Hackathon Judges & Evaluators
            </div>
            <h3 className="text-xl sm:text-2xl font-bold">Explore All 4 Roles in Under 2 Minutes</h3>
            <p className="text-slate-300 text-sm">
              Sign in with one-click demo buttons on the login page to test Patient, Doctor, Nurse Walk-in Desk, and Admin Console side by side.
            </p>
          </div>
          <Link to="/login" className="btn-primary !bg-teal-500 hover:!bg-teal-400 !text-slate-950 shrink-0">
            Try Demo Accounts <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
