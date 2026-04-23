import { NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, Users, Building2, CalendarCheck,
  FileText, DollarSign, LogOut, UsersRound, Settings,
  MessageSquare, ChevronRight, CalendarDays
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../api/axiosInstance';

export default function Sidebar({ isOpen, onClose }) {
  const { user, logout } = useAuth();
  const { unreadCounts, calendarBadge, clearCalendarBadge } = useSocket();
  const navigate = useNavigate();
  const isAdmin = ['super_admin', 'hr_manager'].includes(user?.role);
  const [pendingLeaves, setPendingLeaves] = useState(0);

  useEffect(() => {
    if (!isAdmin) return;
    api.get('/leaves?status=Pending&limit=1')
      .then(res => setPendingLeaves(res.data?.pagination?.total || 0))
      .catch(() => { });
  }, [isAdmin]);

  const handleLogout = () => { logout(); navigate('/login'); };
  const handleNavClick = () => { if (window.innerWidth <= 768) onClose?.(); };

  const initials = user?.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';

  const mainNav = [
    { to: '/dashboard', icon: <LayoutDashboard />, label: 'Dashboard', roles: ['super_admin', 'hr_manager'] },
    { to: '/departments', icon: <Building2 />, label: 'Departments', roles: ['super_admin', 'hr_manager'] },
    { to: '/employees', icon: <Users />, label: 'Employees', roles: ['super_admin', 'hr_manager', 'employee'] },
    { to: '/attendance', icon: <CalendarCheck />, label: 'Attendance', roles: ['super_admin', 'hr_manager', 'employee'] },
    {
      to: '/leaves', icon: <FileText />, label: 'Leaves',
      roles: ['super_admin', 'hr_manager', 'employee'],
      badge: isAdmin && pendingLeaves > 0 ? pendingLeaves : null,
    },
    { to: '/salary', icon: <DollarSign />, label: 'Salary', roles: ['super_admin', 'hr_manager', 'employee'] },
    {
      to: '/chat', icon: <MessageSquare />, label: 'Chat',
      roles: ['super_admin', 'hr_manager', 'employee'],
      badge: unreadCounts > 0 ? unreadCounts : null,
    },
    {
      to: '/calendar', icon: <CalendarDays />, label: 'Calendar',
      roles: ['super_admin', 'hr_manager', 'employee'],
      badge: calendarBadge > 0 ? calendarBadge : null,
      onActivate: clearCalendarBadge,
    },
  ];

  const adminNav = [
    { to: '/users', icon: <UsersRound />, label: 'Users', roles: ['super_admin'] },
    { to: '/settings', icon: <Settings />, label: 'Settings', roles: ['super_admin', 'hr_manager', 'employee'] },
  ];

  const visibleMain = mainNav.filter(i => i.roles.includes(user?.role));
  const visibleAdmin = adminNav.filter(i => i.roles.includes(user?.role));

  const roleLabel = {
    super_admin: 'Super Admin',
    hr_manager: 'HR Manager',
    employee: 'Employee',
  }[user?.role] || user?.role;

  return (
    <>
      <div className={`sidebar-overlay ${isOpen ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Main navigation">

        {/* ── Logo ── */}
        <div className="sidebar-logo">
          <img src="/Cabptoid.svg" alt="Logo" style={{ width: 50, height: 50, marginBottom: 12 }} />
          <div>
            <div className="logo-text" style={{ color: 'var(--sidebar-logo-text, #e8ecf5)' }}>Cabptoid Solutions</div>
            <div className="logo-sub">Enterprise Human Resource Management</div>
          </div>
        </div>

        {/* ── Main Navigation ── */}
        <nav className="sidebar-nav">
          <div className="nav-label" style={{ color: 'var(--sidebar-nav-label)' }}>Main Menu</div>
          {visibleMain.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => { handleNavClick(); item.onActivate?.(); }}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              {item.icon}
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.badge && (
                <span style={{
                  background: 'var(--danger)',
                  color: '#fff',
                  borderRadius: 'var(--radius-full)',
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '1px 7px',
                  minWidth: 18,
                  textAlign: 'center',
                  boxShadow: '0 2px 6px rgba(239,68,68,.4)',
                }}>
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </NavLink>
          ))}

          {/* ── Admin Section ── */}
          {visibleAdmin.length > 0 && (
            <>
              <div className="nav-label" style={{ marginTop: 16, color: 'var(--sidebar-nav-label)' }}>Administration</div>
              {visibleAdmin.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={handleNavClick}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  {item.icon}
                  <span style={{ flex: 1 }}>{item.label}</span>
                </NavLink>
              ))}
            </>
          )}
        </nav>

        {/* ── User Footer ── */}
        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-avatar">{initials}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="user-name" style={{ color: 'var(--sidebar-user-name)' }}>{user?.name || 'User'}</div>
              <div className="user-role">{roleLabel}</div>
            </div>
            <button className="btn-logout" onClick={handleLogout} title="Sign Out" aria-label="Sign Out">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
