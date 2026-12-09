import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useWebAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminConsolePage } from './pages/AdminConsolePage';

function RequireAdmin({ children }) {
  const { hydrating, isAdminAuthenticated } = useWebAuth();
  if (hydrating) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-obsidian text-sm text-slate-400">
        Verifying administrator session...
      </div>
    );
  }
  if (!isAdminAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminConsolePage />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
