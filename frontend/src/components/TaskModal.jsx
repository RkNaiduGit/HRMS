import { useState, useEffect } from 'react';
import { X, CheckSquare, Trash2, User } from 'lucide-react';
import { createTask, updateTask, deleteTask } from '../api/calendar';
import { toUTC, toLocalInput, nowLocalInput, tzAbbr } from '../utils/timezone';
import { useAuth } from '../context/AuthContext';
import api from '../api/axiosInstance';
import toast from 'react-hot-toast';

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const STATUSES   = ['Todo', 'In Progress', 'Done', 'Cancelled'];

const PRIORITY_STYLE = {
  Low:    { bg: '#dcfce7', color: '#16a34a' },
  Medium: { bg: '#dbeafe', color: '#2563eb' },
  High:   { bg: '#fef9c3', color: '#b45309' },
  Urgent: { bg: '#fee2e2', color: '#dc2626' },
};

export default function TaskModal({ task, defaultDate, onClose, onSaved, onDeleted }) {
  const { user } = useAuth();
  const isEdit  = Boolean(task?.id);
  const isAdmin = ['super_admin', 'hr_manager'].includes(user?.role);
  const [users,  setUsers]  = useState([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title:       task?.title       || '',
    description: task?.description || '',
    due_date:    task ? toLocalInput(task.due_date) : (defaultDate ? `${defaultDate}T09:00` : nowLocalInput(24 * 60)),
    priority:    task?.priority    || 'Medium',
    status:      task?.status      || 'Todo',
    user_id:     task?.user_id     || user?.id,
  });

  useEffect(() => {
    if (!isAdmin) return;
    api.get('/users?limit=200')
      .then(res => setUsers(res.data?.data || res.data || []))
      .catch(() => {});
  }, [isAdmin]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('Title is required');
    setSaving(true);

    const payload = {
      title:       form.title,
      description: form.description,
      due_date:    form.due_date ? toUTC(form.due_date) : null,
      priority:    form.priority,
      status:      form.status,
      user_id:     isAdmin ? form.user_id : user.id,
    };

    try {
      if (isEdit) {
        await updateTask(task.id, payload);
        toast.success('Task updated');
      } else {
        await createTask(payload);
        toast.success('Task created');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this task?')) return;
    try {
      await deleteTask(task.id);
      toast.success('Task deleted');
      onDeleted?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 500, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--success-light, #dcfce7)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--success)' }}>
              <CheckSquare size={17} />
            </div>
            <h2 className="modal-title">{isEdit ? 'Edit Task' : 'New Task'}</h2>
          </div>
          <button className="btn-close" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
          <form id="task-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input
                className="form-control" required autoFocus
                placeholder="e.g. Review onboarding documents"
                value={form.title} onChange={e => set('title', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="form-control" rows={2}
                placeholder="Additional details…"
                value={form.description} onChange={e => set('description', e.target.value)}
                style={{ resize: 'vertical' }}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Due Date ({tzAbbr()})</label>
              <input
                className="form-control" type="datetime-local"
                value={form.due_date} onChange={e => set('due_date', e.target.value)}
              />
            </div>

            {/* Priority chips */}
            <div className="form-group">
              <label className="form-label">Priority</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {PRIORITIES.map(p => (
                  <button
                    key={p} type="button"
                    onClick={() => set('priority', p)}
                    style={{
                      padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                      border: `2px solid ${form.priority === p ? PRIORITY_STYLE[p].color : 'var(--border)'}`,
                      background: form.priority === p ? PRIORITY_STYLE[p].bg : 'transparent',
                      color: form.priority === p ? PRIORITY_STYLE[p].color : 'var(--text-secondary)',
                      cursor: 'pointer', transition: 'all .15s',
                    }}
                  >{p}</button>
                ))}
              </div>
            </div>

            {/* Status */}
            <div className="form-group">
              <label className="form-label">Status</label>
              <select className="form-control" value={form.status} onChange={e => set('status', e.target.value)}>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            {/* Assign to (admin only) */}
            {isAdmin && (
              <div className="form-group">
                <label className="form-label">
                  <User size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  Assign to
                </label>
                <select
                  className="form-control"
                  value={form.user_id}
                  onChange={e => set('user_id', Number(e.target.value))}
                >
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.role?.replace(/_/g, ' ')})</option>
                  ))}
                </select>
              </div>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          {isEdit && (
            <button className="btn btn-ghost" onClick={handleDelete} style={{ color: 'var(--danger)', marginRight: 'auto' }}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" form="task-form" type="submit" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Update Task' : 'Create Task'}
          </button>
        </div>
      </div>
    </div>
  );
}
