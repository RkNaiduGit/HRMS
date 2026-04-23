import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Search, IndianRupee, Download, Printer } from 'lucide-react';
import { getSalary, createSalary, updateSalary, deleteSalary } from '../api/salary';
import { getEmployees } from '../api/employees';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import SkeletonTable from '../components/SkeletonTable';
import ConfirmDialog from '../components/ConfirmDialog';
import Pagination from '../components/Pagination';
import Payslip from '../components/Payslip';
import { exportToCSV } from '../utils/csv';
import toast from 'react-hot-toast';

const STATUS_BADGE = { Pending: 'badge-yellow', Paid: 'badge-green', 'On Hold': 'badge-red' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EMPTY = { employee_id: '', month: '', year: new Date().getFullYear(), basic: '', allowances: '', deductions: '', payment_status: 'Pending' };

export default function Salary() {
  const { user } = useAuth();
  const isAdmin = ['super_admin', 'hr_manager'].includes(user?.role);

  const [records, setRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 20 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [confirm, setConfirm] = useState(null);
  const [payslip, setPayslip] = useState(null); // { salary, employee }

  const load = useCallback((page = 1) => {
    setLoading(true);
    Promise.all([
      getSalary(page, pagination.limit),
      isAdmin ? getEmployees(1, 200) : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([sRes, eRes]) => {
        const salData = sRes.data?.data || sRes.data || [];
        const salPagination = sRes.data?.pagination || { page, pages: 1, total: salData.length, limit: pagination.limit };
        setRecords(salData);
        setPagination(salPagination);
        setEmployees(eRes.data?.data || eRes.data || []);
      })
      .catch(() => toast.error('Failed to load salary data'))
      .finally(() => setLoading(false));
  }, [isAdmin, pagination.limit]);

  useEffect(() => { load(1); }, []);

  const openAdd = () => { setEditing(null); setForm(EMPTY); setModal(true); };
  const openEdit = (r) => {
    setEditing(r);
    setForm({ employee_id: r.employee_id, month: r.month, year: r.year, basic: r.basic, allowances: r.allowances, deductions: r.deductions, payment_status: r.payment_status });
    setModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await updateSalary(editing.id, form); toast.success('Salary updated!'); }
      else { await createSalary(form); toast.success('Salary record created!'); }
      setModal(false); load(pagination.page);
    } catch (err) { toast.error(err.response?.data?.message || 'Error'); }
  };

  const handleDelete = (id) => {
    setConfirm({
      message: 'Delete this salary record permanently?',
      onConfirm: async () => {
        try { await deleteSalary(id); toast.success('Deleted'); load(pagination.page); }
        catch { toast.error('Cannot delete'); }
        setConfirm(null);
      },
    });
  };

  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const net = form.basic ? parseFloat(form.basic || 0) + parseFloat(form.allowances || 0) - parseFloat(form.deductions || 0) : null;

  const filtered = records.filter(r => {
    const text = `${r.first_name} ${r.last_name} ${r.emp_code} ${r.position}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Salary &amp; Payroll</h1>
          <p className="page-subtitle">{pagination.total} record{pagination.total !== 1 ? 's' : ''}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {records.length > 0 && (
            <button className="btn btn-ghost" onClick={() => { exportToCSV(records, 'payroll', ['emp_code', 'first_name', 'last_name', 'department_name', 'month', 'year', 'basic', 'allowances', 'deductions', 'net_salary', 'payment_status']); toast.success('Exported'); }}>
              <Download size={16} /> Export CSV
            </button>
          )}
          {isAdmin && <button id="add-salary-btn" className="btn btn-primary" onClick={openAdd}><Plus size={16} />Add Salary Record</button>}
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-bar"><Search size={16} /><input placeholder="Search employee..." value={search} onChange={e => setSearch(e.target.value)} /></div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Employee</th><th>Department</th><th>Period</th><th>Basic</th><th>Allowances</th><th>Deductions</th><th>Net Salary</th><th>Status</th>{isAdmin && <th>Actions</th>}</tr></thead>
            <tbody>
              {loading ? <SkeletonTable cols={isAdmin ? 9 : 8} rows={6} />
                : filtered.length === 0 ? <tr><td colSpan={isAdmin ? 9 : 8}><div className="empty-state"><IndianRupee /><p>No salary records found</p></div></td></tr>
                  : filtered.map(r => (
                    <tr key={r.id}>
                      <td><strong>{r.first_name} {r.last_name}</strong><br /><span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.emp_code}</span></td>
                      <td style={{ color: 'var(--text-secondary)' }}>{r.department_name || '—'}</td>
                      <td>{MONTHS[(r.month || 1) - 1]} {r.year}</td>
                      <td>{fmt(r.basic)}</td>
                      <td style={{ color: 'var(--success)' }}>{fmt(r.allowances)}</td>
                      <td style={{ color: 'var(--danger)' }}>-{fmt(r.deductions)}</td>
                      <td><strong>{fmt(r.net_salary)}</strong></td>
                      <td><span className={`badge ${STATUS_BADGE[r.payment_status] || 'badge-gray'}`}>{r.payment_status}</span></td>
                      <td className="actions">
                        <button className="btn-icon" title="View Payslip"
                          onClick={() => setPayslip({ salary: r, employee: r })}>
                          <Printer size={14} />
                        </button>
                        {isAdmin && <>
                          <button className="btn-icon" title="Edit" onClick={() => openEdit(r)}><Pencil size={14} /></button>
                          {user?.role === 'super_admin' && <button className="btn-icon" style={{ color: 'var(--danger)' }} title="Delete" onClick={() => handleDelete(r.id)}><Trash2 size={14} /></button>}
                        </>}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={pagination.limit} onChange={(p) => load(p)} />
      </div>

      {confirm && <ConfirmDialog message={confirm.message} onConfirm={confirm.onConfirm} onCancel={() => setConfirm(null)} />}
      {payslip && <Payslip salary={payslip.salary} employee={payslip.employee} onClose={() => setPayslip(null)} />}

      {modal && (
        <Modal title={editing ? 'Edit Salary Record' : 'Add Salary Record'} onClose={() => setModal(false)}
          footer={<><button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button><button className="btn btn-primary" form="sal-form" type="submit">{editing ? 'Update' : 'Create'}</button></>}>
          <form id="sal-form" onSubmit={handleSave} className="form-grid">
            {!editing && <div className="form-group full"><label className="form-label">Employee *</label>
              <select required className="form-control" value={form.employee_id} onChange={e => setForm({ ...form, employee_id: e.target.value })}>
                <option value="">Select Employee...</option>
                {employees.map(e => <option key={e.id} value={e.id}>{e.first_name} {e.last_name} ({e.emp_code})</option>)}
              </select></div>}
            <div className="form-group"><label className="form-label">Month *</label>
              <select required className="form-control" value={form.month} onChange={e => setForm({ ...form, month: e.target.value })}>
                <option value="">Select...</option>
                {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select></div>
            <div className="form-group"><label className="form-label">Year *</label><input type="number" required className="form-control" min={2020} max={2099} value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} /></div>
            <div className="form-group"><label className="form-label">Basic Salary (₹) *</label><input type="number" required min={0} className="form-control" value={form.basic} onChange={e => setForm({ ...form, basic: e.target.value })} /></div>
            <div className="form-group"><label className="form-label">Allowances (₹)</label><input type="number" min={0} className="form-control" value={form.allowances} onChange={e => setForm({ ...form, allowances: e.target.value })} /></div>
            <div className="form-group"><label className="form-label">Deductions (₹)</label><input type="number" min={0} className="form-control" value={form.deductions} onChange={e => setForm({ ...form, deductions: e.target.value })} /></div>
            <div className="form-group"><label className="form-label">Payment Status</label>
              <select className="form-control" value={form.payment_status} onChange={e => setForm({ ...form, payment_status: e.target.value })}>
                <option>Pending</option><option>Paid</option><option>On Hold</option>
              </select></div>
            {net !== null && <div className="form-group" style={{ background: 'var(--bg-secondary)', borderRadius: 10, padding: '12px 16px', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Net Salary</span>
              <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)', marginTop: 4 }}>{`₹${net.toLocaleString('en-IN')}`}</div>
            </div>}
          </form>
        </Modal>
      )}
    </div>
  );
}
