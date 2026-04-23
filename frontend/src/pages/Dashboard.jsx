import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import {
  Users, Building2, FileText, CalendarCheck,
  TrendingUp, IndianRupee, UserX, ArrowUpRight,
} from 'lucide-react';
import { getDashboard } from '../api/dashboard';
import api from '../api/axiosInstance';
import SkeletonTable from '../components/SkeletonTable';
import toast from 'react-hot-toast';
import { useTheme } from '../context/ThemeContext';

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const CHART_PALETTE = ['#6366f1','#10b981','#f59e0b','#ef4444','#3b82f6','#a855f7'];

const fmt = (n) =>
  n >= 100000 ? `₹${(n / 100000).toFixed(1)}L`
  : n >= 1000  ? `₹${(n / 1000).toFixed(1)}K`
  : `₹${n}`;

/* ── Custom Tooltip ── */
function ChartTooltip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--card-bg)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      padding: '10px 14px',
      boxShadow: 'var(--shadow-md)',
      fontSize: 12,
    }}>
      <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--text-secondary)', fontSize: 11 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontWeight: 600, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
          <span>{p.name}</span>
          <span>{format ? format(p.value) : p.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData]           = useState(null);
  const [payroll, setPayroll]     = useState([]);
  const [absentees, setAbsentees] = useState([]);
  const [loading, setLoading]     = useState(true);
  const { isDark } = useTheme();

  const axisColor = isDark ? '#3a4d6b' : '#e5e7eb';
  const tickColor = isDark ? '#4d6080' : '#9ca3af';

  useEffect(() => {
    Promise.all([
      getDashboard(),
      api.get('/dashboard/payroll'),
      api.get('/dashboard/absentees'),
    ]).then(([dRes, pRes, aRes]) => {
      setData(dRes.data);
      const payrollData = (pRes.data || []).map(p => ({
        ...p,
        label: `${MONTHS_SHORT[p.month - 1]} '${String(p.year).slice(2)}`,
      }));
      setPayroll(payrollData);
      setAbsentees(aRes.data || []);
    })
      .catch(() => toast.error('Failed to load dashboard data'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Overview of HR operations</p>
        </div>
      </div>
      <div className="stats-grid">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="stat-card" style={{ height: 90 }}>
            <div className="skeleton-cell" style={{ width: 50, height: 50, borderRadius: 14, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div className="skeleton-cell" style={{ width: '60%', height: 26, marginBottom: 6 }} />
              <div className="skeleton-cell" style={{ width: '80%', height: 14 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (!data) return <div className="empty-state"><p>No data available.</p></div>;

  const { stats, monthlySummary, leaveTypes, empByDept } = data;

  const statCards = [
    {
      label: 'Total Employees', value: stats.totalEmployees,
      icon: <Users />, color: '#6366f1', bg: 'rgba(99,102,241,.10)',
      trend: '+2 this month', trendDir: 'up',
    },
    {
      label: 'Departments', value: stats.totalDepartments,
      icon: <Building2 />, color: '#10b981', bg: 'rgba(16,185,129,.10)',
    },
    {
      label: 'Pending Leaves', value: stats.pendingLeaves,
      icon: <FileText />, color: '#f59e0b', bg: 'rgba(245,158,11,.10)',
      trend: 'Awaiting approval', trendDir: 'neutral',
    },
    {
      label: 'Present Today', value: stats.todayPresent,
      icon: <CalendarCheck />, color: '#3b82f6', bg: 'rgba(59,130,246,.10)',
    },
    {
      label: 'Absent Today', value: stats.todayAbsent,
      icon: <TrendingUp />, color: '#ef4444', bg: 'rgba(239,68,68,.10)',
    },
  ];

  const totalPayThisMonth = payroll.length > 0 ? payroll[payroll.length - 1]?.total || 0 : 0;

  return (
    <div style={{ animation: 'fadeIn .3s ease' }}>
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Real-time overview of your HR operations</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            fontSize: 12, color: 'var(--text-muted)', fontWeight: 500,
            background: 'var(--card-bg)', border: '1px solid var(--border)',
            padding: '6px 12px', borderRadius: 8,
          }}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* ── KPI Stat Cards ── */}
      <div className="stats-grid">
        {statCards.map(s => (
          <div key={s.label} className="stat-card">
            <div className="stat-icon" style={{ background: s.bg, color: s.color }}>
              {s.icon}
            </div>
            <div>
              <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
              <div className="stat-label">{s.label}</div>
              {s.trend && (
                <div className={`stat-trend ${s.trendDir === 'up' ? 'up' : s.trendDir === 'down' ? 'down' : ''}`}>
                  {s.trendDir === 'up' && <ArrowUpRight size={11} />}
                  {s.trend}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Payroll KPI */}
        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'rgba(168,85,247,.10)', color: '#a855f7' }}>
            <IndianRupee />
          </div>
          <div>
            <div className="stat-value" style={{ color: '#a855f7', fontSize: 22 }}>
              {fmt(totalPayThisMonth)}
            </div>
            <div className="stat-label">Payroll This Month</div>
          </div>
        </div>
      </div>

      {/* ── Charts Row 1 ── */}
      <div className="charts-grid" style={{ marginBottom: 20 }}>
        {/* Attendance Trend */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Attendance Trend</h3>
              <p className="card-subtitle">Last 6 months overview</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 272 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySummary} margin={{ top: 4, right: 4, left: -16, bottom: 0 }} barGap={3}>
                <CartesianGrid strokeDasharray="3 3" stroke={axisColor} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--hover-row)' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="present" fill="#6366f1" name="Present" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="absent"  fill="#ef4444" name="Absent"  radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="late"    fill="#f59e0b" name="Late"    radius={[5, 5, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Leave Distribution */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Leave Distribution</h3>
              <p className="card-subtitle">By leave type</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 272 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={leaveTypes}
                  dataKey="count"
                  nameKey="leave_type"
                  cx="50%"
                  cy="48%"
                  outerRadius={88}
                  innerRadius={44}
                  paddingAngle={3}
                >
                  {leaveTypes.map((_, i) => (
                    <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, n) => [`${v} leave(s)`, n]}
                  contentStyle={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ── Charts Row 2 ── */}
      <div className="charts-grid" style={{ marginBottom: 20 }}>
        {/* Payroll Trend */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Payroll Trend</h3>
              <p className="card-subtitle">Net payroll last 6 months</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 272 }}>
            {payroll.length === 0 ? (
              <div className="empty-state">
                <IndianRupee style={{ width: 40, height: 40, opacity: .25 }} />
                <p>No payroll data yet</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={payroll} margin={{ top: 4, right: 4, left: 14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={axisColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: tickColor }} tickFormatter={v => fmt(v)} axisLine={false} tickLine={false} />
                  <Tooltip
                    content={<ChartTooltip format={v => `₹${Number(v).toLocaleString('en-IN')}`} />}
                    cursor={{ fill: 'var(--hover-row)' }}
                  />
                  <Bar dataKey="total" fill="#a855f7" name="Net Payroll" radius={[5, 5, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Top Absentees */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserX size={16} style={{ color: 'var(--danger)' }} />
                Top Absentees
              </h3>
              <p className="card-subtitle">This month</p>
            </div>
          </div>
          <div style={{ padding: 0 }}>
            {absentees.length === 0 ? (
              <div className="empty-state">
                <p>No absences recorded this month 🎉</p>
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Employee', 'Dept', 'Days'].map(h => (
                      <th key={h} style={{
                        padding: '11px 16px',
                        fontSize: 10.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '.7px',
                        color: 'var(--text-muted)',
                        textAlign: h === 'Days' ? 'center' : 'left',
                        borderBottom: '1px solid var(--border)',
                        background: 'var(--table-head-bg)',
                      }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {absentees.map((a, i) => (
                    <tr key={a.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 32, height: 32, borderRadius: '50%',
                            background: `hsl(${i * 55 + 210},65%,55%)`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: '#fff', fontSize: 11.5, fontWeight: 700, flexShrink: 0,
                          }}>
                            {a.first_name[0]}{a.last_name[0]}
                          </div>
                          <div>
                            <div style={{ fontWeight: 650, fontSize: 13 }}>{a.first_name} {a.last_name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{a.emp_code}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontSize: 13 }}>
                        {a.department || '—'}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <span className="badge badge-red">{a.absent_count}d</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* ── Employees by Dept ── */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Headcount by Department</h3>
            <p className="card-subtitle">Employee distribution across departments</p>
          </div>
        </div>
        <div className="card-body" style={{ height: 230 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={empByDept} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={axisColor} vertical={false} />
              <XAxis dataKey="department" tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: tickColor }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--hover-row)' }} />
              <Bar dataKey="count" name="Employees" radius={[5, 5, 0, 0]} maxBarSize={40}>
                {empByDept.map((_, i) => (
                  <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
