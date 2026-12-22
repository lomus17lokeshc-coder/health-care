import React from 'react';
import { Loader2 } from 'lucide-react';

export function LoadingState({ label = 'Loading live data...' }) {
  return (
    <div className="card p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
      <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
