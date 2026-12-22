import React from 'react';
import { PhoneCall } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function EmergencyBanner() {
  const { t } = useAuth();
  return (
    <div className="bg-rose-700 text-white text-sm no-print">
      <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-center gap-2 text-center font-medium">
        <PhoneCall className="w-4 h-4 shrink-0" />
        <span>{t.emergencyBanner}</span>
      </div>
    </div>
  );
}
