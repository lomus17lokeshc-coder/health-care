import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';

import { LandingPage } from './pages/LandingPage';
import { AboutPage } from './pages/AboutPage';
import { PublicDisplayPage } from './pages/PublicDisplayPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { PatientDashboard } from './pages/PatientDashboard';
import { PatientTokenPage } from './pages/PatientTokenPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { QueueAiPage } from './pages/QueueAiPage';
import { MedicineAiPage } from './pages/MedicineAiPage';
import { PatientProfilePage } from './pages/PatientProfilePage';
import { DoctorDashboard } from './pages/DoctorDashboard';
import { NurseDashboard } from './pages/NurseDashboard';
import { AdminDashboard } from './pages/AdminDashboard';

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <ToastProvider>
          <BrowserRouter>
            <div className="min-h-screen flex flex-col bg-slate-50">
              <Navbar />
              <main className="flex-1">
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/display" element={<PublicDisplayPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  <Route
                    path="/patient"
                    element={
                      <ProtectedRoute roles={['patient']}>
                        <PatientDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/patient/token/:id"
                    element={
                      <ProtectedRoute roles={['patient', 'doctor', 'nurse', 'admin']}>
                        <PatientTokenPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/patient/appointments"
                    element={
                      <ProtectedRoute roles={['patient']}>
                        <AppointmentsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/patient/queue-ai"
                    element={
                      <ProtectedRoute roles={['patient', 'doctor', 'nurse', 'admin']}>
                        <QueueAiPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/patient/medicine-ai"
                    element={
                      <ProtectedRoute roles={['patient', 'doctor', 'nurse', 'admin']}>
                        <MedicineAiPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/patient/profile"
                    element={
                      <ProtectedRoute roles={['patient', 'doctor', 'nurse', 'admin']}>
                        <PatientProfilePage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/doctor"
                    element={
                      <ProtectedRoute roles={['doctor', 'admin']}>
                        <DoctorDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/nurse"
                    element={
                      <ProtectedRoute roles={['nurse', 'admin']}>
                        <NurseDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute roles={['admin']}>
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
              <footer className="border-t border-slate-200 bg-white py-5 px-4 text-center text-xs text-slate-500 no-print">
                CareQueue Demo — Privacy-First Smart Hospital Queue Management • Public screens show token numbers only • No Aadhaar required.
              </footer>
            </div>
          </BrowserRouter>
        </ToastProvider>
      </SocketProvider>
    </AuthProvider>
  );
}
