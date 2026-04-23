import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Building2 } from 'lucide-react';
import { getDepartments, createDepartment, updateDepartment, deleteDepartment } from '../api/departments';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import toast from 'react-hot-toast';

const EMPTY = { name: '', description: '', manager_name: '' };

export default function Departments() {
  const { user } = useAuth();
  const isAdmin = ['super_admin', 'hr_manager'].includes(user?.role);
  const [depts, setDepts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = () => {
    setLoading(true);
    getDepartments()
      .then(r => setDepts(r.data))
      .catch(() => toast.error('Failed to load departments'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const openAdd = () => { setEditing(null); setForm(EMPTY); setModal(true); };
  const openEdit = (d) => { setEditing(d); setForm({ name: d.name, description: d.description || '', manager_name: d.manager_name || '' }); setModal(true); };
  const closeModal = () => setModal(false);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await updateDepartment(editing.id, form);
        toast.success('Department updated!');
      } else {
        await createDepartment(form);
        toast.success('Department created!');
      }
      closeModal(); load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error saving department');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this department?')) return;
    try {
      await deleteDepartment(id);
      toast.success('Deleted'); load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot delete');
    }
  };

  const filtered = depts.filter(d => d.name.toLowerCase().includes(search.toLowerCase()) || (d.manager_name || '').toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Departments</h1>
          <p className="page-subtitle">{depts.length} department{depts.length !== 1 ? 's' : ''} total</p>
        </div>
        {isAdmin && (
          <button id="add-dept-btn" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Department
          </button>
        )}
      </div>

      <div className="filter-bar">
        <div className="search-bar">
          <Search size={16} />
          <input placeholder="Search departments..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Department</th><th>Description</th><th>Manager</th><th>Created</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign:'center', padding: 32, color:'var(--text-muted)' }}>Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="6"><div className="empty-state"><Building2 /><p>No departments found</p></div></td></tr>
              ) : filtered.map((d, i) => (
                <tr key={d.id}>
                  <td style={{ color:'var(--text-muted)' }}>{i+1}</td>
                  <td><strong>{d.name}</strong></td>
                  <td style={{ color:'var(--text-secondary)', maxWidth:220, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.description || '—'}</td>
                  <td>{d.manager_name || '—'}</td>
                  <td style={{ color:'var(--text-muted)' }}>{new Date(d.created_at).toLocaleDateString()}</td>
                  {isAdmin && (
                    <td className="actions">
                      <button className="btn-icon" onClick={() => openEdit(d)} title="Edit"><Pencil size={14}/></button>
                      {user?.role === 'super_admin' && (
                        <button className="btn-icon" style={{color:'var(--danger)'}} onClick={() => handleDelete(d.id)} title="Delete"><Trash2 size={14}/></button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title={editing ? 'Edit Department' : 'Add Department'} onClose={closeModal}
          footer={<><button className="btn btn-ghost" onClick={closeModal}>Cancel</button><button className="btn btn-primary" form="dept-form" type="submit">{editing ? 'Update' : 'Create'}</button></>}>
          <form id="dept-form" onSubmit={handleSave} className="form-grid">
            <div className="form-group full">
              <label className="form-label">Department Name *</label>
              <input className="form-control" required value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Engineering" />
            </div>
            <div className="form-group full">
              <label className="form-label">Description</label>
              <input className="form-control" value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Brief description" />
            </div>
            <div className="form-group full">
              <label className="form-label">Manager Name</label>
              <input className="form-control" value={form.manager_name} onChange={e => setForm({...form, manager_name: e.target.value})} placeholder="e.g. John Smith" />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
