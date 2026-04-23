import { useEffect, useState } from 'react';
import { Plus, Edit2, KeyRound, UserCheck, UserX, Users as UsersIcon } from 'lucide-react';
import api from '../api/axiosInstance';
import { getEmployees } from '../api/employees';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import SkeletonTable from '../components/SkeletonTable';
import toast from 'react-hot-toast';

const EMPTY_FORM = { name:'', email:'', password:'', role:'employee', employee_id:'' };
const ROLES = ['super_admin','hr_manager','employee'];

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers]       = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [modal, setModal]       = useState(null); // null | 'create' | 'edit' | 'reset'
  const [selected, setSelected] = useState(null);
  const [form, setForm]         = useState(EMPTY_FORM);
  const [resetPwd, setResetPwd] = useState('');
  const [confirm, setConfirm]   = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get('/users'),
      getEmployees(1, 200),
    ]).then(([uRes, eRes]) => {
      setUsers(uRes.data || []);
      setEmployees(eRes.data?.data || eRes.data || []);
    }).catch(() => toast.error('Failed to load users'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(EMPTY_FORM); setModal('create'); };
  const openEdit   = (u) => {
    setSelected(u);
    setForm({ name: u.name, email: u.email, password:'', role: u.role, employee_id: u.employee_id || '' });
    setModal('edit');
  };
  const openReset  = (u) => { setSelected(u); setResetPwd(''); setModal('reset'); };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', { ...form, employee_id: form.employee_id || null });
      toast.success('User created');
      setModal(null); load();
    } catch (err) { toast.error(err.response?.data?.message || 'Error'); }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/users/${selected.id}`, {
        name: form.name, role: form.role,
        employee_id: form.employee_id || null,
        is_active: selected.is_active,
      });
      toast.success('User updated');
      setModal(null); load();
    } catch (err) { toast.error(err.response?.data?.message || 'Error'); }
  };

  const handleToggleActive = (u) => {
    setConfirm({
      message: `${u.is_active ? 'Deactivate' : 'Activate'} user "${u.name}"?`,
      confirmLabel: u.is_active ? 'Deactivate' : 'Activate',
      onConfirm: async () => {
        try {
          await api.put(`/users/${u.id}`, {
            name: u.name, role: u.role,
            employee_id: u.employee_id || null,
            is_active: !u.is_active,
          });
          toast.success(`User ${u.is_active ? 'deactivated' : 'activated'}`);
          load();
        } catch { toast.error('Failed to update'); }
        setConfirm(null);
      },
    });
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetPwd || resetPwd.length < 6) return toast.error('Password must be at least 6 characters');
    try {
      await api.put(`/users/${selected.id}/password`, { password: resetPwd });
      toast.success('Password reset successfully');
      setModal(null);
    } catch (err) { toast.error(err.response?.data?.message || 'Error'); }
  };

  const roleColor = { super_admin:'badge-purple', hr_manager:'badge-blue', employee:'badge-green' };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">{users.length} user account{users.length !== 1 ? 's' : ''}</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}><Plus size={16}/> Add User</button>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th><th>Email</th><th>Role</th><th>Linked Employee</th>
                <th>Status</th><th>Created</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <SkeletonTable cols={7} rows={6} /> : users.length === 0
                ? <tr><td colSpan={7}><div className="empty-state"><UsersIcon/><p>No users found</p></div></td></tr>
                : users.map(u => (
                  <tr key={u.id} style={{ opacity: u.is_active ? 1 : 0.5 }}>
                    <td>
                      <strong>{u.name}</strong>
                      {u.id === me?.id && <span className="badge badge-blue" style={{ marginLeft:6 }}>You</span>}
                    </td>
                    <td style={{ color:'var(--text-secondary)' }}>{u.email}</td>
                    <td><span className={`badge ${roleColor[u.role] || 'badge-gray'}`}>{u.role?.replace(/_/g,' ')}</span></td>
                    <td>
                      {u.employee_name
                        ? <><strong>{u.employee_name}</strong><br/><span style={{ fontSize:11, color:'var(--text-muted)' }}>{u.emp_code}</span></>
                        : <span style={{ color:'var(--text-muted)' }}>—</span>}
                    </td>
                    <td>
                      <span className={`badge ${u.is_active ? 'badge-green' : 'badge-red'}`}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ color:'var(--text-secondary)', fontSize:12 }}>
                      {new Date(u.created_at).toLocaleDateString('en-IN')}
                    </td>
                    <td className="actions">
                      <button className="btn-icon" title="Edit" onClick={() => openEdit(u)}><Edit2 size={14}/></button>
                      <button className="btn-icon" title="Reset Password" onClick={() => openReset(u)}><KeyRound size={14}/></button>
                      {u.id !== me?.id && (
                        <button className="btn-icon" style={{ color: u.is_active ? 'var(--danger)' : 'var(--success)' }}
                          title={u.is_active ? 'Deactivate' : 'Activate'} onClick={() => handleToggleActive(u)}>
                          {u.is_active ? <UserX size={14}/> : <UserCheck size={14}/>}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {modal === 'create' && (
        <Modal title="Create User" onClose={() => setModal(null)} footer={
          <><button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" form="user-form" type="submit">Create</button></>
        }>
          <form id="user-form" onSubmit={handleCreate} className="form-grid">
            <div className="form-group full"><label className="form-label">Full Name *</label>
              <input required className="form-control" value={form.name} onChange={e => setForm({...form,name:e.target.value})} />
            </div>
            <div className="form-group"><label className="form-label">Email *</label>
              <input required type="email" className="form-control" value={form.email} onChange={e => setForm({...form,email:e.target.value})} />
            </div>
            <div className="form-group"><label className="form-label">Password *</label>
              <input required type="password" className="form-control" minLength={6} value={form.password} onChange={e => setForm({...form,password:e.target.value})} placeholder="Min 6 chars" />
            </div>
            <div className="form-group"><label className="form-label">Role *</label>
              <select required className="form-control" value={form.role} onChange={e => setForm({...form,role:e.target.value})}>
                {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g,' ')}</option>)}
              </select>
            </div>
            <div className="form-group"><label className="form-label">Link to Employee</label>
              <select className="form-control" value={form.employee_id} onChange={e => setForm({...form,employee_id:e.target.value})}>
                <option value="">None</option>
                {employees.map(e => <option key={e.id} value={e.id}>{e.first_name} {e.last_name} ({e.emp_code})</option>)}
              </select>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit User Modal */}
      {modal === 'edit' && (
        <Modal title="Edit User" onClose={() => setModal(null)} footer={
          <><button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" form="edit-user-form" type="submit">Save</button></>
        }>
          <form id="edit-user-form" onSubmit={handleUpdate} className="form-grid">
            <div className="form-group full"><label className="form-label">Full Name *</label>
              <input required className="form-control" value={form.name} onChange={e => setForm({...form,name:e.target.value})} />
            </div>
            <div className="form-group"><label className="form-label">Role *</label>
              <select required className="form-control" value={form.role} onChange={e => setForm({...form,role:e.target.value})}>
                {ROLES.map(r => <option key={r} value={r}>{r.replace(/_/g,' ')}</option>)}
              </select>
            </div>
            <div className="form-group"><label className="form-label">Link to Employee</label>
              <select className="form-control" value={form.employee_id} onChange={e => setForm({...form,employee_id:e.target.value})}>
                <option value="">None</option>
                {employees.map(e => <option key={e.id} value={e.id}>{e.first_name} {e.last_name} ({e.emp_code})</option>)}
              </select>
            </div>
          </form>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {modal === 'reset' && (
        <Modal title={`Reset Password — ${selected?.name}`} onClose={() => setModal(null)} footer={
          <><button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-danger" form="reset-pwd-form" type="submit">Reset Password</button></>
        }>
          <form id="reset-pwd-form" onSubmit={handleResetPassword}>
            <div className="form-group">
              <label className="form-label">New Password *</label>
              <input required type="password" className="form-control" minLength={6} value={resetPwd}
                onChange={e => setResetPwd(e.target.value)} placeholder="Min 6 characters" />
              <p style={{ fontSize:12, color:'var(--text-muted)', marginTop:6 }}>
                The user will need to use this new password on their next login.
              </p>
            </div>
          </form>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog message={confirm.message} confirmLabel={confirm.confirmLabel}
          onConfirm={confirm.onConfirm} onCancel={() => setConfirm(null)} />
      )}
    </div>
  );
}
