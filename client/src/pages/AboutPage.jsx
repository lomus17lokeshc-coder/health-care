import React from 'react';
import { ShieldCheck, AlertTriangle, Database, HeartHandshake } from 'lucide-react';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <div className="card p-6 sm:p-8 space-y-3">
        <h1 className="text-3xl font-extrabold text-slate-900">About CareQueue</h1>
        <p className="text-slate-600 leading-relaxed">
          CareQueue is a privacy-first Smart Hospital Queue Management System designed for both busy government outpatient departments (OPDs) and small private multi-specialty clinics. Every patient screen focuses on large readable numbers, plain language, and multilingual support (English, हिन्दी, తెలుగు).
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card p-6 space-y-2">
          <ShieldCheck className="w-6 h-6 text-brand-600" />
          <h2 className="font-bold text-slate-900">Privacy by Design</h2>
          <p className="text-sm text-slate-600">
            No Aadhaar is required for queue tokens. Public lobby TVs show only token numbers (e.g., GEN-004). Medicine image lookups run in memory and are never saved as search history.
          </p>
        </div>
        <div className="card p-6 space-y-2">
          <AlertTriangle className="w-6 h-6 text-rose-600" />
          <h2 className="font-bold text-slate-900">Safety & AI Guardrails</h2>
          <p className="text-sm text-slate-600">
            AI never diagnoses illnesses, never prescribes dosages, and never changes emergency queue priority. Clinical staff retain 100% authority over priority overrides.
          </p>
        </div>
        <div className="card p-6 space-y-2">
          <Database className="w-6 h-6 text-sky-600" />
          <h2 className="font-bold text-slate-900">Real-Time Architecture</h2>
          <p className="text-sm text-slate-600">
            Built with React, Node.js, Express, MongoDB atomic counters, and Socket.IO live broadcasting with automatic reconnect synchronization.
          </p>
        </div>
        <div className="card p-6 space-y-2">
          <HeartHandshake className="w-6 h-6 text-emerald-600" />
          <h2 className="font-bold text-slate-900">Honest Demo Limitations</h2>
          <p className="text-sm text-slate-600">
            Wait-time estimates use a transparent baseline formula blended with today’s completed visits. SMS/email sending is marked unconfigured until real provider credentials are supplied.
          </p>
        </div>
      </div>
    </div>
  );
}
