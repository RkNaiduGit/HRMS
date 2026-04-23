import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Departments from './pages/Departments';
import Employees from './pages/Employees';
import EmployeeProfile from './pages/EmployeeProfile';
import Attendance from './pages/Attendance';
import Leaves from './pages/Leaves';
import Salary from './pages/Salary';
import Users from './pages/Users';
import Settings from './pages/Settings';
import Chat from './pages/Chat';
import Calendar from './pages/Calendar';
import MeetingRoom from './pages/MeetingRoom';
import { SocketProvider } from './context/SocketContext';
import GlobalCallPopup from './components/GlobalCallPopup';

function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  return (
    <div className="app-shell">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="main-content">
        <Navbar onMenuClick={() => setSidebarOpen(o => !o)} />
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 3500,
                style: {
                  borderRadius: '12px',
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '13.5px',
                  fontWeight: 500,
                  boxShadow: '0 8px 30px rgba(0,0,0,.18)',
                  padding: '12px 16px',
                  maxWidth: 380,
                },
                success: {
                  iconTheme: { primary: '#10b981', secondary: '#fff' },
                  style: { border: '1px solid rgba(16,185,129,.25)' },
                },
                error: {
                  iconTheme: { primary: '#ef4444', secondary: '#fff' },
                  style: { border: '1px solid rgba(239,68,68,.25)' },
                },
              }}
            />
            <GlobalCallPopup />
            <Routes>
            <Route path="/" element={<Login />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route path="/dashboard" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager']}>
                <Layout><Dashboard /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/departments" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager']}>
                <Layout><Departments /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/employees" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Employees /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/employees/:id" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><EmployeeProfile /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/attendance" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Attendance /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/leaves" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Leaves /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/salary" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Salary /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/users" element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <Layout><Users /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/settings" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Settings /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/chat" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Chat /></Layout>
              </ProtectedRoute>
            } />

            <Route path="/calendar" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <Layout><Calendar /></Layout>
              </ProtectedRoute>
            } />
            <Route path="/meeting/:id" element={
              <ProtectedRoute allowedRoles={['super_admin', 'hr_manager', 'employee']}>
                <MeetingRoom />
              </ProtectedRoute>
            } />

            <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
