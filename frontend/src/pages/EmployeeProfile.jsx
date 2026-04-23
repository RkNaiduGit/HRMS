import { useEffect, useState } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import {
  ArrowLeft, User, CalendarCheck, FileText, DollarSign,
  CheckCircle, XCircle, Clock, AlertCircle
} from 'lucide-react';
import api from '../api/axiosInstance';
import { getSalary } from '../api/salary';
import { getLeaves } from '../api/leaves';
import { useAuth } from '../context/AuthContext';
import SkeletonTable from '../components/SkeletonTable';
import Payslip from '../components/Payslip';
import toast from 'react-hot-toast';

const STATUS_ATT = {
  Present:  { cls: 'badge-green',  icon: <CheckCircle size={10}/> },
  Absent:   { cls: 'badge-red',    icon: <XCircle size={10}/> },
  Late:     { cls: 'badge-yellow', icon: <Clock size={10}/> },
  'Half Day':{ cls: 'badge-blue',  icon: <AlertCircle size={10}/> },
  Holiday:  { cls: 'badge-purple', icon: <CheckCircle size={10}/> },
};
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export default function EmployeeProfile() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const { user }   = useAuth();
  const [tab, setTab]         = useState('overview');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [salary, setSalary]   = useState([]);
  const [leaves, setLeaves]   = useState([]);
  const [payslip, setPayslip] = useState(null); // {salary, employee}

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/employees/${id}/profile`),
      getSalary(1, 12),
      getLeaves(1, 20),
    ]).then(([pRes, sRes, lRes]) => {
      setProfile(pRes.data);
      setSalary(sRes.data?.data || sRes.data || []);
      // Filter leaves for this employee only (employees see all their own, admins see all)
      const allLeaves = lRes.data?.data || lRes.data || [];
      setLeaves(allLeaves.filter(l => String(l.employee_id) === String(id)));
    }).catch(err => {
      toast.error(err.response?.data?.message || 'Failed to load profile');
      navigate('/employees');
    }).finally(() => setLoading(false));
  }, [id]);

  if (loading) return (
    <div className="card" style={{ padding: 40 }}>
      <SkeletonTable cols={4} rows={6} />
    </div>
  );

  const { employee, attendanceSummary, recentAttendance } = profile || {};
  const initials = `${employee?.first_name?.[0] || ''}${employee?.last_name?.[0] || ''}`;

  const statBox = (label, value, color) => (
    <div className="stat-card" style={{ flexDirection:'column', alignItems:'flex-start', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'.6px' }}>{label}</span>
      <span style={{ fontSize:28, fontWeight:800, color }}>{value ?? '—'}</span>
    </div>
  );

  return (
    <div>
      {/* Page header */}
      <div className="page-header">
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/employees')}>
            <ArrowLeft size={16}/> Back
          </button>
          <div>
            <h1 className="page-title">Employee Profile</h1>
            <p className="page-subtitle">{employee?.emp_code}</p>
          </div>
        </div>
      </div>

      {/* Hero card */}
      <div className="card" style={{ padding:'28px 28px 0', marginBottom:20 }}>
        <div style={{ display:'flex', gap:20, alignItems:'flex-start', flexWrap:'wrap', marginBottom:24 }}>
          <div style={{
            width:72, height:72, borderRadius:'50%', background:'var(--accent)',
            display:'flex', alignItems:'center', justifyContent:'center',
            color:'#fff', fontSize:26, fontWeight:800, flexShrink:0
          }}>{initials}</div>
          <div style={{ flex:1, minWidth:200 }}>
            <h2 style={{ fontSize:22, fontWeight:800, color:'var(--text-primary)', marginBottom:4 }}>
              {employee?.first_name} {employee?.last_name}
            </h2>
            <p style={{ color:'var(--text-secondary)', fontSize:14 }}>{employee?.position || '—'}</p>
            <div style={{ display:'flex', gap:8, marginTop:8, flexWrap:'wrap' }}>
              <span className={`badge ${employee?.status === 'Active' ? 'badge-green' : 'badge-gray'}`}>{employee?.status}</span>
              <span className="badge badge-blue">{employee?.department_name || '—'}</span>
            </div>
          </div>
          <div style={{ textAlign:'right' }}>
            <p style={{ fontSize:12, color:'var(--text-muted)' }}>Joined</p>
            <p style={{ fontWeight:700 }}>{employee?.join_date ? new Date(employee.join_date).toLocaleDateString('en-IN') : '—'}</p>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display:'flex', gap:0, borderTop:'1px solid var(--border)' }}>
          {[
            { key:'overview',   icon:<User size={14}/>,         label:'Overview'   },
            { key:'attendance', icon:<CalendarCheck size={14}/>, label:'Attendance' },
            { key:'leaves',     icon:<FileText size={14}/>,      label:'Leaves'     },
            { key:'salary',     icon:<DollarSign size={14}/>,    label:'Salary'     },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{
              display:'flex', alignItems:'center', gap:6, padding:'12px 20px',
              background:'none', border:'none', cursor:'pointer', fontSize:13, fontWeight:600,
              color: tab === t.key ? 'var(--accent)' : 'var(--text-secondary)',
              borderBottom: tab === t.key ? '2px solid var(--accent)' : '2px solid transparent',
              transition:'all .15s',
            }}>{t.icon}{t.label}</button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      {tab === 'overview' && (
        <div>
          <div className="stats-grid" style={{ marginBottom:20 }}>
            {statBox('Present This Month', attendanceSummary?.present, 'var(--success)')}
            {statBox('Absent This Month',  attendanceSummary?.absent,  'var(--danger)')}
            {statBox('Late This Month',    attendanceSummary?.late,    'var(--warning)')}
            {statBox('Half Days',          attendanceSummary?.half_day,'var(--info)')}
          </div>
          <div className="card">
            <div className="card-header"><span className="card-title">Personal Information</span></div>
            <div className="card-body" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              {[
                ['Employee Code', employee?.emp_code],
                ['Department',    employee?.department_name],
                ['Position',      employee?.position],
                ['Join Date',     employee?.join_date ? new Date(employee.join_date).toLocaleDateString('en-IN') : '—'],
                ['Email',         employee?.email || '(encrypted)'],
                ['Phone',         employee?.phone || '(encrypted)'],
              ].map(([label, val]) => (
                <div key={label}>
                  <p style={{ fontSize:11, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'.6px', marginBottom:4 }}>{label}</p>
                  <p style={{ fontWeight:600, color:'var(--text-primary)' }}>{val || '—'}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="card">
          <div className="card-header"><span className="card-title">Recent Attendance (Last 30 Records)</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Check In</th><th>Check Out</th><th>Status</th></tr></thead>
              <tbody>
                {recentAttendance?.length === 0
                  ? <tr><td colSpan={4}><div className="empty-state"><p>No attendance records</p></div></td></tr>
                  : recentAttendance?.map(a => (
                    <tr key={a.id}>
                      <td>{new Date(a.date).toLocaleDateString('en-IN', { weekday:'short', day:'2-digit', month:'short' })}</td>
                      <td>{a.check_in || '—'}</td>
                      <td>{a.check_out || '—'}</td>
                      <td><span className={`badge ${STATUS_ATT[a.status]?.cls || 'badge-gray'}`}>{a.status}</span></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="card">
          <div className="card-header"><span className="card-title">Leave History (This Year)</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Reason</th></tr></thead>
              <tbody>
                {leaves.length === 0
                  ? <tr><td colSpan={6}><div className="empty-state"><p>No leave records</p></div></td></tr>
                  : leaves.map(l => {
                    const days = Math.floor((new Date(l.to_date) - new Date(l.from_date)) / 86400000) + 1;
                    return (
                      <tr key={l.id}>
                        <td><span className="badge badge-purple">{l.leave_type}</span></td>
                        <td>{new Date(l.from_date).toLocaleDateString('en-IN')}</td>
                        <td>{new Date(l.to_date).toLocaleDateString('en-IN')}</td>
                        <td>{days}d</td>
                        <td><span className={`badge ${l.status==='Approved'?'badge-green':l.status==='Rejected'?'badge-red':'badge-yellow'}`}>{l.status}</span></td>
                        <td style={{ color:'var(--text-secondary)', maxWidth:160, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{l.reason||'—'}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'salary' && (
        <div className="card">
          <div className="card-header"><span className="card-title">Salary History</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Period</th><th>Basic</th><th>Allowances</th><th>Deductions</th><th>Net Pay</th><th>Status</th><th>Payslip</th></tr></thead>
              <tbody>
                {salary.length === 0
                  ? <tr><td colSpan={7}><div className="empty-state"><p>No salary records</p></div></td></tr>
                  : salary.filter(s => String(s.employee_id) === String(id)).map(s => (
                    <tr key={s.id}>
                      <td><strong>{MONTHS[s.month-1]} {s.year}</strong></td>
                      <td>₹{Number(s.basic||0).toLocaleString('en-IN')}</td>
                      <td>₹{Number(s.allowances||0).toLocaleString('en-IN')}</td>
                      <td>₹{Number(s.deductions||0).toLocaleString('en-IN')}</td>
                      <td><strong>₹{Number(s.net_salary||0).toLocaleString('en-IN')}</strong></td>
                      <td><span className={`badge ${s.payment_status==='Paid'?'badge-green':s.payment_status==='On Hold'?'badge-red':'badge-yellow'}`}>{s.payment_status}</span></td>
                      <td>
                        <button className="btn-icon" title="View Payslip" onClick={() => setPayslip({ salary:s, employee })}>
                          📄
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {payslip && (
        <Payslip salary={payslip.salary} employee={payslip.employee} onClose={() => setPayslip(null)} />
      )}
    </div>
  );
}
