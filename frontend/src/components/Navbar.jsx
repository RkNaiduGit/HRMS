import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Shield, Sun, Moon, Menu, ChevronRight } from 'lucide-react';

const PAGE_META = {
  '/dashboard':   { title: 'Dashboard',       sub: 'Overview of HR operations' },
  '/departments': { title: 'Departments',      sub: 'Manage organizational units' },
  '/employees':   { title: 'Employees',        sub: 'Staff directory & profiles' },
  '/attendance':  { title: 'Attendance',       sub: 'Track attendance records' },
  '/leaves':      { title: 'Leave Management', sub: 'Leave requests & approvals' },
  '/salary':      { title: 'Salary & Payroll', sub: 'Payroll & compensation' },
  '/users':       { title: 'User Management',  sub: 'Accounts & access control' },
  '/settings':    { title: 'Settings',          sub: 'System configuration' },
  '/chat':        { title: 'Team Chat',         sub: 'Internal communication' },
};

export default function Navbar({ onMenuClick }) {
  const { pathname } = useLocation();
  const { user }     = useAuth();
  const { isDark, toggleTheme } = useTheme();

  // Match exact or prefix
  const meta = PAGE_META[pathname] || PAGE_META[Object.keys(PAGE_META).find(k => pathname.startsWith(k))] || { title: 'HRMS', sub: '' };

  const roleColors = {
    super_admin: { bg: 'rgba(139,92,246,.12)', color: '#8b5cf6', border: 'rgba(139,92,246,.2)' },
    hr_manager:  { bg: 'rgba(59,130,246,.12)',  color: '#3b82f6', border: 'rgba(59,130,246,.2)' },
    employee:    { bg: 'rgba(16,185,129,.12)',  color: '#10b981', border: 'rgba(16,185,129,.2)' },
  };
  const rc = roleColors[user?.role] || roleColors.employee;
  const roleLabel = { super_admin: 'Super Admin', hr_manager: 'HR Manager', employee: 'Employee' }[user?.role] || user?.role;

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button className="btn-hamburger" onClick={onMenuClick} aria-label="Toggle menu">
          <Menu size={20} />
        </button>

        <div>
          <h1 className="navbar-title">{meta.title}</h1>
          {meta.sub && (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 1, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ color: 'var(--text-muted)', opacity: .6 }}>HRMS</span>
              <ChevronRight size={10} style={{ opacity: .4 }} />
              <span style={{ color: 'var(--text-secondary)' }}>{meta.title}</span>
            </div>
          )}
        </div>
      </div>

      <div className="navbar-right">
        {/* Role Badge */}
        <div className="role-badge" style={{ background: rc.bg, color: rc.color, borderColor: rc.border }}>
          <Shield size={11} />
          {roleLabel}
        </div>

        <div className="navbar-divider" />

        {/* Theme toggle */}
        <button
          className="btn-theme"
          onClick={toggleTheme}
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {isDark
            ? <Sun size={16} style={{ color: '#fbbf24' }} />
            : <Moon size={16} />
          }
        </button>
      </div>
    </header>
  );
}
