import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';

export function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2 text-slate-600 font-medium">
        <Loader2 className="w-5 h-5 animate-spin text-brand-600" />
        Loading your workspace...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (roles && !roles.includes(user.role)) {
    const homeMap = {
      patient: '/patient',
      doctor: '/doctor',
      nurse: '/nurse',
      admin: '/admin',
    };
    return <Navigate to={homeMap[user.role] || '/'} replace />;
  }

  return children;
}
