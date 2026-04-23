import { useEffect, useState, useCallback } from 'react';
import { Plus, Check, X, Trash2, Search, FileText, Download } from 'lucide-react';
import { getLeaves, applyLeave, patchLeaveStatus, deleteLeave } from '../api/leaves';
import { getEmployees } from '../api/employees';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import SkeletonTable from '../components/SkeletonTable';
import ConfirmDialog from '../components/ConfirmDialog';
import Pagination from '../components/Pagination';
import { exportToCSV } from '../utils/csv';
import toast from 'react-hot-toast';

const STATUS_BADGE = { Pending: 'badge-yellow', Approved: 'badge-green', Rejected: 'badge-red' };
const LEAVE_TYPES = ['Annual', 'Sick', 'Casual', 'Maternity', 'Paternity', 'Emergency', 'Unpaid'];
const EMPTY = { employee_id: '', leave_type: 'Annual', from_date: '', to_date: '', reason: '' };

export default function Leaves() {
  const { user } = useAuth();
  const isAdmin = ['super_admin', 'hr_manager'].includes(user?.role);

  const [leaves, setLeaves] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 50 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback((page = 1) => {
    setLoading(true);
    Promise.all([
      getLeaves(page, pagination.limit),
      isAdmin ? getEmployees(1, 200) : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([lRes, eRes]) => {
        // Handle paginated response { data, pagination } or plain array
        const leaveData = lRes.data?.data || lRes.data || [];
        const leavePagination = lRes.data?.pagination || { page, pages: 1, total: leaveData.length, limit: pagination.limit };
        setLeaves(Array.isArray(leaveData) ? leaveData : []);
        setPagination(leavePagination);
        const empData = eRes.data?.data || eRes.data || [];
        setEmployees(Array.isArray(empData) ? empData : []);
      })
      .catch(() => toast.error('Failed to load leaves'))
      .finally(() => setLoading(false));
  }, [isAdmin, pagination.limit]);

  useEffect(() => { load(1); }, []);

  const handleApply = async (e) => {
    e.preventDefault();

    // Validation for future dates only
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fromDateObj = new Date(form.from_date);

    if (fromDateObj < today) {
      toast.error('Leave can only be applied for today or future dates.');
      return;
    }

    try {
      const payload = { ...form };
      if (!payload.employee_id) {
        delete payload.employee_id;
      }

      await applyLeave(payload);
      toast.success('Leave applied!');
      setModal(false);
      load(pagination.page);
    } catch (err) { toast.error(err.response?.data?.message || 'Error applying leave'); }
  };

  const handleApproveReject = async (id, status) => {
    try {
      await patchLeaveStatus(id, status);
      toast.success(`Leave ${status.toLowerCase()}!`);
      load(pagination.page);
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to update'); }
  };

  const handleDelete = (id) => {
    setConfirm({
      message: 'Delete this leave request permanently?',
      onConfirm: async () => {
        try { await deleteLeave(id); toast.success('Leave request deleted'); load(pagination.page); }
        catch { toast.error('Cannot delete'); }
        setConfirm(null);
      },
    });
  };

  const daysCount = (from, to) => {
    if (!from || !to) return '—';
    const diff = (new Date(to) - new Date(from)) / (1000 * 60 * 60 * 24) + 1;
    return `${diff} day${diff !== 1 ? 's' : ''}`;
  };

  const filtered = leaves.filter(l => {
    const name = `${l.first_name || ''} ${l.last_name || ''} ${l.emp_code || ''} ${l.leave_type}`.toLowerCase();
    return name.includes(search.toLowerCase()) && (!statusFilter || l.status === statusFilter);
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Leave Management</h1>
          <p className="page-subtitle">{pagination.total} request{pagination.total !== 1 ? 's' : ''}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {leaves.length > 0 && (
            <button className="btn btn-ghost" onClick={() => {
              exportToCSV(leaves, 'leaves', ['emp_code', 'first_name', 'last_name', 'leave_type', 'from_date', 'to_date', 'status', 'reason']);
              toast.success('Exported to CSV');
            }}>
              <Download size={16} /> Export CSV
            </button>
          )}
          <button id="apply-leave-btn" className="btn btn-primary" onClick={() => { setForm(EMPTY); setModal(true); }}>
            <Plus size={16} /> Apply Leave
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-bar">
          <Search size={16} />
          <input placeholder="Search employee or type..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="form-control" style={{ width: 'auto' }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          <option>Pending</option><option>Approved</option><option>Rejected</option>
        </select>
        {statusFilter && <button className="btn btn-ghost btn-sm" onClick={() => setStatusFilter('')}>Clear</button>}
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th><th>Type</th><th>From</th><th>To</th>
                <th>Days</th><th>Reason</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonTable cols={8} rows={7} />
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8}><div className="empty-state"><FileText /><p>No leave requests found</p></div></td></tr>
              ) : (
                filtered.map(l => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.first_name} {l.last_name}</strong>
                      <br /><span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{l.emp_code}</span>
                    </td>
                    <td><span className="badge badge-purple">{l.leave_type}</span></td>
                    <td>{l.from_date ? new Date(l.from_date).toLocaleDateString() : '—'}</td>
                    <td>{l.to_date ? new Date(l.to_date).toLocaleDateString() : '—'}</td>
                    <td>{daysCount(l.from_date, l.to_date)}</td>
                    <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {l.reason || '—'}
                    </td>
                    <td><span className={`badge ${STATUS_BADGE[l.status] || 'badge-gray'}`}>{l.status}</span></td>
                    <td className="actions">
                      {isAdmin && l.status === 'Pending' && (
                        <>
                          <button className="btn-icon" style={{ color: 'var(--success)' }} title="Approve" onClick={() => handleApproveReject(l.id, 'Approved')}>
                            <Check size={14} />
                          </button>
                          <button className="btn-icon" style={{ color: 'var(--danger)' }} title="Reject" onClick={() => handleApproveReject(l.id, 'Rejected')}>
                            <X size={14} />
                          </button>
                        </>
                      )}
                      {(user?.role === 'super_admin' || (user?.role === 'employee' && l.status === 'Pending')) && (
                        <button className="btn-icon" style={{ color: 'var(--danger)' }} title="Delete" onClick={() => handleDelete(l.id)}>
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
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
        <Modal
          title="Apply for Leave"
          onClose={() => setModal(false)}
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
              <button className="btn btn-primary" form="leave-form" type="submit">Apply</button>
            </>
          }
        >
          <form id="leave-form" onSubmit={handleApply} className="form-grid">
            {isAdmin && (
              <div className="form-group full">
                <label className="form-label">Employee *</label>
                <select required className="form-control" value={form.employee_id} onChange={e => setForm({ ...form, employee_id: e.target.value })}>
                  <option value="">Select Employee...</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.first_name} {e.last_name} ({e.emp_code})</option>)}
                </select>
              </div>
            )}
            <div className="form-group full">
              <label className="form-label">Leave Type *</label>
              <select required className="form-control" value={form.leave_type} onChange={e => setForm({ ...form, leave_type: e.target.value })}>
                {LEAVE_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">From Date *</label>
              <input type="date" required className="form-control" value={form.from_date} min={new Date().toISOString().split('T')[0]} onChange={e => setForm({ ...form, from_date: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">To Date *</label>
              <input type="date" required className="form-control" value={form.to_date} min={form.from_date} onChange={e => setForm({ ...form, to_date: e.target.value })} />
            </div>
            <div className="form-group full">
              <label className="form-label">Reason</label>
              <textarea className="form-control" rows={3} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Please describe the reason..." />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
