import { useState } from 'react';
import { Lock, User, ShieldCheck } from 'lucide-react';
import api from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function Settings() {
  const { user } = useAuth();
  const [form, setForm] = useState({ old_password:'', new_password:'', confirm_password:'' });
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (form.new_password !== form.confirm_password) {
      return toast.error('New passwords do not match');
    }
    if (form.new_password.length < 6) {
      return toast.error('New password must be at least 6 characters');
    }
    setSaving(true);
    try {
      await api.put('/auth/password', {
        old_password: form.old_password,
        new_password: form.new_password,
      });
      toast.success('Password changed successfully!');
      setForm({ old_password:'', new_password:'', confirm_password:'' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  const initials = user?.name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase() || 'U';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Manage your account and preferences</p>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20, maxWidth:900 }}>

        {/* Profile Card */}
        <div className="card">
          <div className="card-header">
            <span className="card-title" style={{ display:'flex', alignItems:'center', gap:8 }}>
              <User size={16}/> My Profile
            </span>
          </div>
          <div className="card-body">
            <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:24, padding:'16px', background:'var(--bg)', borderRadius:10, border:'1px solid var(--border)' }}>
              <div style={{
                width:56, height:56, borderRadius:'50%', background:'var(--accent)',
                display:'flex', alignItems:'center', justifyContent:'center',
                color:'#fff', fontSize:20, fontWeight:800, flexShrink:0,
              }}>{initials}</div>
              <div>
                <p style={{ fontWeight:700, fontSize:16, color:'var(--text-primary)' }}>{user?.name}</p>
                <p style={{ color:'var(--text-secondary)', fontSize:13 }}>{user?.email}</p>
                <span className="badge badge-purple" style={{ marginTop:6 }}>{user?.role?.replace(/_/g,' ')}</span>
              </div>
            </div>

            <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
              {[
                ['Full Name',  user?.name],
                ['Email',      user?.email],
                ['Role',       user?.role?.replace(/_/g,' ')],
                ['Account ID', `#${user?.id}`],
              ].map(([label, val]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'10px 0', borderBottom:'1px solid var(--border)' }}>
                  <span style={{ color:'var(--text-secondary)', fontSize:13 }}>{label}</span>
                  <span style={{ fontWeight:600, fontSize:13, color:'var(--text-primary)' }}>{val || '—'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Change Password Card */}
        <div className="card">
          <div className="card-header">
            <span className="card-title" style={{ display:'flex', alignItems:'center', gap:8 }}>
              <Lock size={16}/> Change Password
            </span>
          </div>
          <div className="card-body">
            <form onSubmit={handleChangePassword} style={{ display:'flex', flexDirection:'column', gap:14 }}>
              <div className="form-group">
                <label className="form-label">Current Password *</label>
                <input type="password" className="form-control" required value={form.old_password}
                  onChange={e => setForm({...form, old_password:e.target.value})} placeholder="Enter current password" />
              </div>
              <div className="form-group">
                <label className="form-label">New Password *</label>
                <input type="password" className="form-control" required minLength={6} value={form.new_password}
                  onChange={e => setForm({...form, new_password:e.target.value})} placeholder="Min 6 characters" />
              </div>
              <div className="form-group">
                <label className="form-label">Confirm New Password *</label>
                <input type="password" className="form-control" required value={form.confirm_password}
                  onChange={e => setForm({...form, confirm_password:e.target.value})} placeholder="Repeat new password" />
                {form.confirm_password && form.new_password !== form.confirm_password && (
                  <p style={{ fontSize:12, color:'var(--danger)', marginTop:4 }}>Passwords do not match</p>
                )}
              </div>

              <div style={{ background:'var(--accent-light)', borderRadius:8, padding:'12px 14px', border:'1px solid rgba(99,102,241,.2)', marginBottom:4 }}>
                <p style={{ fontSize:12, color:'var(--accent)', display:'flex', gap:6, alignItems:'center' }}>
                  <ShieldCheck size={14}/> Use a strong password with letters, numbers and a symbol.
                </p>
              </div>

              <button type="submit" className="btn btn-primary" disabled={saving} style={{ justifyContent:'center' }}>
                {saving ? 'Saving...' : 'Change Password'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
