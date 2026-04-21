import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout         from './components/Layout.jsx';
import Landing        from './pages/Landing.jsx';
import Dashboard      from './pages/Dashboard.jsx';
import NewScrape      from './pages/NewScrape.jsx';
import Jobs           from './pages/Jobs.jsx';
import JobDetail      from './pages/JobDetail.jsx';
import Leads          from './pages/Leads.jsx';
import Settings       from './pages/Settings.jsx';
import Login          from './pages/Login.jsx';
import Register       from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword  from './pages/ResetPassword.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background:   '#111827',
              color:        '#f1f5f9',
              border:       '1px solid #1f2937',
              borderRadius: '12px',
              fontSize:     '14px',
              fontFamily:   'Inter, sans-serif',
            },
            success: { iconTheme: { primary: '#22c55e', secondary: '#111827' } },
            error:   { iconTheme: { primary: '#ef4444', secondary: '#111827' } },
          }}
        />
        <Routes>
          {/* Public landing */}
          <Route path="/" element={<Landing />} />

          {/* Auth pages */}
          <Route path="/login"           element={<Login />} />
          <Route path="/register"        element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />

          {/* Protected app — all under /dashboard namespace */}
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
            <Route index element={<Dashboard />} />
          </Route>

          {/* Other protected routes (keep original paths for backwards compat) */}
          <Route element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
            <Route path="scrape"     element={<NewScrape />} />
            <Route path="jobs"       element={<Jobs />} />
            <Route path="jobs/:id"   element={<JobDetail />} />
            <Route path="leads"      element={<Leads />} />
            <Route path="settings"   element={<Settings />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
