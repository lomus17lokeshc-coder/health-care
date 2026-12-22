import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  LogOut,
  Tv,
  MessageSquare,
  Pill,
  Calendar,
  User,
  LayoutDashboard,
  Shield,
  Stethoscope,
  ClipboardPlus,
  Wifi,
  WifiOff,
  Globe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { EmergencyBanner } from './EmergencyBanner';

export function Navbar() {
  const { user, logout, lang, setLang, t } = useAuth();
  const { connected } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navLinkClass = (path) =>
    `inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
      location.pathname === path
        ? 'bg-brand-50 text-brand-800 border border-brand-200'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <EmergencyBanner />
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm">
            <Activity className="w-5 h-5" />
          </div>
          <div className="leading-tight hidden sm:block">
            <div className="font-extrabold text-slate-900 text-lg tracking-tight">{t.brand}</div>
            <div className="text-[11px] font-medium text-slate-500">Privacy-First OPD</div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {!user && (
            <>
              <Link to="/display" className={navLinkClass('/display')}>
                <Tv className="w-4 h-4" />
                <span className="hidden md:inline">{t.navDisplay}</span>
              </Link>
              <Link to="/about" className={navLinkClass('/about')}>
                {t.navAbout}
              </Link>
            </>
          )}

          {user?.role === 'patient' && (
            <>
              <Link to="/patient" className={navLinkClass('/patient')}>
                <LayoutDashboard className="w-4 h-4" />
                <span className="hidden sm:inline">Queue</span>
              </Link>
              <Link to="/patient/appointments" className={navLinkClass('/patient/appointments')}>
                <Calendar className="w-4 h-4" />
                <span className="hidden md:inline">{t.appointments}</span>
              </Link>
              <Link to="/patient/queue-ai" className={navLinkClass('/patient/queue-ai')}>
                <MessageSquare className="w-4 h-4" />
                <span className="hidden sm:inline">Queue AI</span>
              </Link>
              <Link to="/patient/medicine-ai" className={navLinkClass('/patient/medicine-ai')}>
                <Pill className="w-4 h-4" />
                <span className="hidden sm:inline">Medicine AI</span>
              </Link>
              <Link to="/patient/profile" className={navLinkClass('/patient/profile')}>
                <User className="w-4 h-4" />
                <span className="hidden lg:inline">{t.profile}</span>
              </Link>
            </>
          )}

          {user?.role === 'doctor' && (
            <>
              <Link to="/doctor" className={navLinkClass('/doctor')}>
                <Stethoscope className="w-4 h-4" />
                <span>Doctor Desk</span>
              </Link>
              <Link to="/display" className={navLinkClass('/display')}>
                <Tv className="w-4 h-4" />
                <span className="hidden sm:inline">Lobby TV</span>
              </Link>
            </>
          )}

          {user?.role === 'nurse' && (
            <>
              <Link to="/nurse" className={navLinkClass('/nurse')}>
                <ClipboardPlus className="w-4 h-4" />
                <span>Nurse Desk</span>
              </Link>
              <Link to="/display" className={navLinkClass('/display')}>
                <Tv className="w-4 h-4" />
                <span className="hidden sm:inline">Lobby TV</span>
              </Link>
            </>
          )}

          {user?.role === 'admin' && (
            <>
              <Link to="/admin" className={navLinkClass('/admin')}>
                <Shield className="w-4 h-4" />
                <span>Admin Console</span>
              </Link>
              <Link to="/doctor" className={navLinkClass('/doctor')}>
                <Stethoscope className="w-4 h-4" />
                <span className="hidden md:inline">Doctor View</span>
              </Link>
              <Link to="/nurse" className={navLinkClass('/nurse')}>
                <ClipboardPlus className="w-4 h-4" />
                <span className="hidden md:inline">Walk-ins</span>
              </Link>
              <Link to="/display" className={navLinkClass('/display')}>
                <Tv className="w-4 h-4" />
                <span className="hidden lg:inline">Lobby TV</span>
              </Link>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
              connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
            title={connected ? 'Live queue connection active' : 'Reconnecting to live queue'}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {connected ? 'Live' : 'Syncing'}
          </div>

          <label className="inline-flex items-center gap-1 bg-slate-100 px-2 py-1.5 rounded-xl border border-slate-200">
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="en">EN</option>
              <option value="hi">हिं</option>
              <option value="te">తె</option>
            </select>
          </label>

          {!user ? (
            <div className="flex items-center gap-2">
              <Link to="/login" className="btn-secondary !min-h-[40px] !px-3.5 text-sm">
                {t.navLogin}
              </Link>
              <Link to="/register" className="btn-primary !min-h-[40px] !px-3.5 text-sm hidden sm:inline-flex">
                {t.navRegister}
              </Link>
            </div>
          ) : (
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">{t.logout}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
