import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Search, Users, Download, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getEmployees, createEmployee, updateEmployee, deleteEmployee } from '../api/employees';
import { getDepartments } from '../api/departments';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import SkeletonTable from '../components/SkeletonTable';
import ConfirmDialog from '../components/ConfirmDialog';
import Pagination from '../components/Pagination';
import { exportToCSV } from '../utils/csv';
import toast from 'react-hot-toast';

const EMPTY = { emp_code:'', first_name:'', last_name:'', email:'', phone:'', national_id:'', department_id:'', position:'', salary:'', join_date:'', status:'Active' };
const STATUS_BADGE = { Active:'badge-green', Inactive:'badge-gray', 'On Leave':'badge-yellow' };

export default function Employees() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const isAdmin = ['super_admin', 'hr_manager'].includes(user?.role);

  const [employees, setEmployees]   = useState([]);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 20 });
  const [search, setSearch]         = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading]       = useState(true);
  const [modal, setModal]           = useState(false);
  const [editing, setEditing]       = useState(null);
  const [form, setForm]             = useState(EMPTY);
  const [confirm, setConfirm]       = useState(null); // { message, onConfirm }

  const load = useCallback((page = 1) => {
    setLoading(true);
    Promise.all([
      getEmployees(page, pagination.limit),
      getDepartments(),
    ])
      .then(([eRes, dRes]) => {
        // Handle both paginated {data, pagination} and plain array responses
        const empData = eRes.data?.data || eRes.data || [];
        const empPagination = eRes.data?.pagination || { page, pages: 1, total: empData.length, limit: pagination.limit };
        setEmployees(empData);
        setPagination(empPagination);
        setDepartments(dRes.data || []);
      })
      .catch(() => toast.error('Failed to load data'))
      .finally(() => setLoading(false));
  }, [pagination.limit]);

  useEffect(() => { load(1); }, []);

  const openAdd  = () => { setEditing(null); setForm(EMPTY); setModal(true); };
  const openEdit = (e) => {
    setEditing(e);
    setForm({
      emp_code: e.emp_code, first_name: e.first_name, last_name: e.last_name,
      email: e.email, phone: e.phone || '', national_id: e.national_id || '',
      department_id: e.department_id || '', position: e.position || '',
      salary: e.salary || '', join_date: e.join_date?.split('T')[0] || '', status: e.status,
    });
    setModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await updateEmployee(editing.id, form); toast.success('Employee updated!'); }
      else { await createEmployee(form); toast.success('Employee created!'); }
      setModal(false); load(pagination.page);
    } catch (err) { toast.error(err.response?.data?.message || 'Error saving'); }
  };

  const handleDelete = (id) => {
    setConfirm({
      message: 'Are you sure you want to permanently delete this employee? This action cannot be undone.',
      onConfirm: async () => {
        try { await deleteEmployee(id); toast.success('Employee deleted'); load(pagination.page); }
        catch (err) { toast.error(err.response?.data?.message || 'Cannot delete'); }
        setConfirm(null);
      },
    });
  };

  const handleExport = () => {
    exportToCSV(employees, 'employees',
      ['emp_code', 'first_name', 'last_name', 'email', 'department_name', 'position', 'join_date', 'status'],
      { emp_code: 'Code', first_name: 'First Name', last_name: 'Last Name', email: 'Email', department_name: 'Department', position: 'Position', join_date: 'Join Date', status: 'Status' }
    );
    toast.success('Exported to CSV');
  };

  const filtered = employees.filter(e => {
    const text = `${e.first_name} ${e.last_name} ${e.emp_code} ${e.position}`.toLowerCase();
    return text.includes(search.toLowerCase()) && (!deptFilter || String(e.department_id) === deptFilter);
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Employees</h1>
          <p className="page-subtitle">{pagination.total} employee{pagination.total !== 1 ? 's' : ''}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isAdmin && employees.length > 0 && (
            <button className="btn btn-ghost" onClick={handleExport} title="Export to CSV">
              <Download size={16} /> Export CSV
            </button>
          )}
          {isAdmin && <button id="add-emp-btn" className="btn btn-primary" onClick={openAdd}><Plus size={16} /> Add Employee</button>}
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-bar">
          <Search size={16} />
          <input placeholder="Search employees..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {isAdmin && (
          <select className="form-control" style={{ width:'auto' }} value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th><th>Name</th><th>Email</th><th>Department</th><th>Position</th><th>Join Date</th><th>Status</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTable cols={isAdmin ? 8 : 7} rows={6} />
              ) : filtered.length === 0 ? (
                <tr><td colSpan={isAdmin ? 8 : 7}><div className="empty-state"><Users /><p>No employees found</p></div></td></tr>
              ) : filtered.map(emp => (
                <tr key={emp.id}>
                  <td>
                    <code style={{
                      fontSize: 12,
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      padding: '2px 8px',
                      borderRadius: 5,
                      fontFamily: "'SF Mono','Fira Code',monospace",
                      border: '1px solid var(--border)',
                    }}>{emp.emp_code}</code>
                  </td>
                  <td>
                    <button
                      onClick={() => navigate(`/employees/${emp.id}`)}
                      style={{ background:'none', border:'none', cursor:'pointer', display:'flex', alignItems:'center', gap:4, padding:0 }}
                    >
                      <strong style={{ color:'var(--accent)' }}>{emp.first_name} {emp.last_name}</strong>
                      <ExternalLink size={11} style={{ color:'var(--accent)', opacity:.7 }}/>
                    </button>
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{emp.email}</td>
                  <td>{emp.department_name || '—'}</td>
                  <td>{emp.position || '—'}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{emp.join_date ? new Date(emp.join_date).toLocaleDateString() : '—'}</td>
                  <td><span className={`badge ${STATUS_BADGE[emp.status] || 'badge-gray'}`}>{emp.status}</span></td>
                  {isAdmin && (
                    <td className="actions">
                      <button className="btn-icon" title="Edit" onClick={() => openEdit(emp)}><Pencil size={14}/></button>
                      {user?.role === 'super_admin' && (
                        <button className="btn-icon" style={{color:'var(--danger)'}} title="Delete" onClick={() => handleDelete(emp.id)}><Trash2 size={14}/></button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={pagination.page}
          pages={pagination.pages}
          total={pagination.total}
          limit={pagination.limit}
          onChange={(p) => load(p)}
        />
      </div>

      {confirm && (
        <ConfirmDialog
          message={confirm.message}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
          confirmLabel="Delete"
        />
      )}

      {modal && (
        <Modal title={editing ? 'Edit Employee' : 'Add Employee'} onClose={() => setModal(false)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button><button className="btn btn-primary" form="emp-form" type="submit">{editing ? 'Update' : 'Create'}</button></>}>
          <form id="emp-form" onSubmit={handleSave} className="form-grid">
            <div className="form-group"><label className="form-label">Emp Code *</label><input className="form-control" required value={form.emp_code} onChange={e => setForm({...form, emp_code:e.target.value})} placeholder="EMP001" /></div>
            <div className="form-group"><label className="form-label">First Name *</label><input className="form-control" required value={form.first_name} onChange={e => setForm({...form, first_name:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Last Name *</label><input className="form-control" required value={form.last_name} onChange={e => setForm({...form, last_name:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Email *</label><input type="email" className="form-control" required value={form.email} onChange={e => setForm({...form, email:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Phone</label><input className="form-control" value={form.phone} onChange={e => setForm({...form, phone:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">National ID</label><input className="form-control" value={form.national_id} onChange={e => setForm({...form, national_id:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Department</label>
              <select className="form-control" value={form.department_id} onChange={e => setForm({...form, department_id:e.target.value})}>
                <option value="">Select...</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="form-group"><label className="form-label">Position</label><input className="form-control" value={form.position} onChange={e => setForm({...form, position:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Salary (₹)</label><input type="number" className="form-control" value={form.salary} onChange={e => setForm({...form, salary:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Join Date</label><input type="date" className="form-control" value={form.join_date} onChange={e => setForm({...form, join_date:e.target.value})} /></div>
            <div className="form-group"><label className="form-label">Status</label>
              <select className="form-control" value={form.status} onChange={e => setForm({...form, status:e.target.value})}>
                <option>Active</option><option>Inactive</option><option>On Leave</option>
              </select>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
