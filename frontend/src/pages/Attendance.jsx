import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Search, CalendarCheck, Download } from 'lucide-react';
import { getAttendance, createAttendance, updateAttendance, deleteAttendance } from '../api/attendance';
import { getEmployees } from '../api/employees';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import SkeletonTable from '../components/SkeletonTable';
import ConfirmDialog from '../components/ConfirmDialog';
import Pagination from '../components/Pagination';
import SelfAttendance from '../components/SelfAttendance';
import { exportToCSV } from '../utils/csv';
import toast from 'react-hot-toast';

const STATUS_BADGE = { Present:'badge-green', Absent:'badge-red', Late:'badge-yellow', 'Half Day':'badge-orange', Holiday:'badge-blue' };
const EMPTY = { employee_id:'', date:'', check_in:'', check_out:'', status:'Present' };

const getLocalDate = () => {
  const d = new Date();
  return new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
};

export default function Attendance() {
  const { user } = useAuth();
  const isAdmin = ['super_admin','hr_manager'].includes(user?.role);

  const [records, setRecords]     = useState([]);
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 50 });
  const [search, setSearch]       = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading]     = useState(true);
  const [modal, setModal]         = useState(false);
  const [editing, setEditing]     = useState(null);
  const [form, setForm]           = useState(EMPTY);
  const [confirm, setConfirm]     = useState(null);

  const load = useCallback((page = 1) => {
    setLoading(true);
    Promise.all([
      getAttendance(page, pagination.limit),
      isAdmin ? getEmployees(1, 200) : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([aRes, eRes]) => {
        const attData = aRes.data?.data || aRes.data || [];
        const attPagination = aRes.data?.pagination || { page, pages: 1, total: attData.length, limit: pagination.limit };
        setRecords(attData);
        setPagination(attPagination);
        const empData = eRes.data?.data || eRes.data || [];
        setEmployees(empData);
      })
      .catch(() => toast.error('Failed to load attendance'))
      .finally(() => setLoading(false));
  }, [isAdmin, pagination.limit]);

  useEffect(() => { load(1); }, []);

  const openAdd  = () => { setEditing(null); setForm({...EMPTY, date: getLocalDate()}); setModal(true); };
  const openEdit = (r) => { setEditing(r); setForm({ employee_id:r.employee_id, date:r.date?.split('T')[0], check_in:r.check_in||'', check_out:r.check_out||'', status:r.status }); setModal(true); };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await updateAttendance(editing.id, form); toast.success('Updated!'); }
      else { await createAttendance(form); toast.success('Attendance marked!'); }
      setModal(false); load(pagination.page);
    } catch (err) { toast.error(err.response?.data?.message || 'Error'); }
  };

  const handleDelete = (id) => {
    setConfirm({
      message: 'Delete this attendance record?',
      onConfirm: async () => {
        try { await deleteAttendance(id); toast.success('Deleted'); load(pagination.page); }
        catch { toast.error('Cannot delete'); }
        setConfirm(null);
      },
    });
  };

  const filtered = records.filter(r => {
    const name = `${r.first_name} ${r.last_name} ${r.emp_code}`.toLowerCase();
    return name.includes(search.toLowerCase()) && (!dateFilter || r.date?.startsWith(dateFilter));
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Attendance</h1>
          <p className="page-subtitle">{pagination.total} records</p>
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          {records.length > 0 && (
            <button className="btn btn-ghost" onClick={() => { exportToCSV(records, 'attendance', ['emp_code','first_name','last_name','date','check_in','check_out','status']); toast.success('Exported'); }}>
              <Download size={16} /> Export CSV
            </button>
          )}
          {isAdmin && <button id="add-att-btn" className="btn btn-primary" onClick={openAdd}><CalendarCheck size={16}/> Mark Attendance</button>}
        </div>
      </div>

      <div className="filter-bar">
        <div className="search-bar"><Search size={16}/><input placeholder="Search employee..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <input type="date" className="form-control" style={{width:'auto'}} value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />
        {dateFilter && <button className="btn btn-ghost btn-sm" onClick={()=>setDateFilter('')}>Clear</button>}
      </div>

      {!isAdmin && (
        <div style={{ marginBottom: '2rem' }}>
          <SelfAttendance onMarked={() => load(pagination.page)} />
        </div>
      )}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Employee</th><th>Check In</th><th>Check Out</th><th>Status</th>{isAdmin&&<th>Actions</th>}</tr></thead>
            <tbody>
              {loading ? <SkeletonTable cols={isAdmin ? 6 : 5} rows={8} />
              : filtered.length===0 ? <tr><td colSpan={isAdmin?6:5}><div className="empty-state"><CalendarCheck/><p>No attendance records found</p></div></td></tr>
              : filtered.map(r => (
                <tr key={r.id}>
                  <td>{r.date ? new Date(r.date).toLocaleDateString(undefined, { timeZone: 'UTC' }) : '—'}</td>
                  <td><strong>{r.first_name} {r.last_name}</strong><br/><span style={{fontSize:11,color:'var(--text-muted)'}}>{r.emp_code}</span></td>
                  <td>{r.check_in || '—'}</td>
                  <td>{r.check_out || '—'}</td>
                  <td><span className={`badge ${STATUS_BADGE[r.status]||'badge-gray'}`}>{r.status}</span></td>
                  {isAdmin&&<td className="actions">
                    <button className="btn-icon" title="Edit" onClick={()=>openEdit(r)}><Pencil size={14}/></button>
                    {user?.role==='super_admin'&&<button className="btn-icon" style={{color:'var(--danger)'}} title="Delete" onClick={()=>handleDelete(r.id)}><Trash2 size={14}/></button>}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={pagination.limit} onChange={(p) => load(p)} />
      </div>

      {confirm && <ConfirmDialog message={confirm.message} onConfirm={confirm.onConfirm} onCancel={() => setConfirm(null)} />}

      {modal && (
        <Modal title={editing?'Edit Attendance':'Mark Attendance'} onClose={()=>setModal(false)}
          footer={<><button className="btn btn-ghost" onClick={()=>setModal(false)}>Cancel</button><button className="btn btn-primary" form="att-form" type="submit">{editing?'Update':'Save'}</button></>}>
          <form id="att-form" onSubmit={handleSave} className="form-grid">
            {!editing && <div className="form-group full"><label className="form-label">Employee *</label>
              <select required className="form-control" value={form.employee_id} onChange={e=>setForm({...form,employee_id:e.target.value})}>
                <option value="">Select Employee...</option>
                {employees.map(e=><option key={e.id} value={e.id}>{e.first_name} {e.last_name} ({e.emp_code})</option>)}
              </select></div>}
            <div className="form-group"><label className="form-label">Date *</label><input type="date" className="form-control" required value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></div>
            <div className="form-group"><label className="form-label">Status</label>
              <select className="form-control" value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>
                {['Present','Absent','Late','Half Day','Holiday'].map(s=><option key={s}>{s}</option>)}
              </select></div>
            <div className="form-group"><label className="form-label">Check In</label><input type="time" className="form-control" value={form.check_in} onChange={e=>setForm({...form,check_in:e.target.value})}/></div>
            <div className="form-group"><label className="form-label">Check Out</label><input type="time" className="form-control" value={form.check_out} onChange={e=>setForm({...form,check_out:e.target.value})}/></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
