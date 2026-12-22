import React from 'react';

const STATUS_STYLES = {
  Waiting: 'bg-amber-50 text-amber-800 border-amber-200',
  'Checked In': 'bg-sky-50 text-sky-800 border-sky-200',
  Called: 'bg-violet-100 text-violet-900 border-violet-300 animate-pulse',
  'In Consultation': 'bg-teal-100 text-teal-900 border-teal-300',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Skipped: 'bg-slate-100 text-slate-700 border-slate-300',
  Cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Approved: 'bg-rose-100 text-rose-900 border-rose-300',
  Rejected: 'bg-slate-100 text-slate-700 border-slate-300',
  Booked: 'bg-sky-50 text-sky-800 border-sky-200',
  Available: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Busy: 'bg-amber-50 text-amber-800 border-amber-200',
  Break: 'bg-orange-50 text-orange-800 border-orange-200',
  Offline: 'bg-slate-100 text-slate-600 border-slate-300',
};

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${cls}`}>
      {status}
    </span>
  );
}
