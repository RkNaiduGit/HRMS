import { useState, useEffect } from 'react';
import { X, Clock, MapPin, Users, Trash2, CalendarDays, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { createMeeting, updateMeeting, deleteMeeting } from '../api/calendar';
import { toUTC, toLocalInput, formatDateTime, nowLocalInput, tzAbbr } from '../utils/timezone';
import api from '../api/axiosInstance';
import toast from 'react-hot-toast';

const PRIORITY_COLORS = {
  Low:    { bg: 'var(--badge-green-bg)',   color: 'var(--badge-green-text)' },
  Medium: { bg: 'var(--badge-blue-bg)',    color: 'var(--badge-blue-text)' },
  High:   { bg: 'var(--badge-yellow-bg)', color: 'var(--badge-yellow-text)' },
  Urgent: { bg: 'var(--badge-red-bg)',     color: 'var(--badge-red-text)' },
};

export default function MeetingModal({ meeting, defaultDate, onClose, onSaved, onDeleted }) {
  const navigate = useNavigate();
  const isEdit = Boolean(meeting?.id);
  const [users, setUsers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title:        meeting?.title       || '',
    description:  meeting?.description || '',
    location:     meeting?.location    || '',
    start_time:   meeting ? toLocalInput(meeting.start_time) : (defaultDate ? `${defaultDate}T09:00` : nowLocalInput(30)),
    end_time:     meeting ? toLocalInput(meeting.end_time)   : (defaultDate ? `${defaultDate}T10:00` : nowLocalInput(90)),
    attendee_ids: meeting?.attendee_ids
      ? String(meeting.attendee_ids).split(',').map(Number).filter(Boolean)
      : [],
  });

  useEffect(() => {
    api.get('/users?limit=200')
      .then(res => setUsers(res.data?.data || res.data || []))
      .catch(() => {});
  }, []);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const toggleAttendee = (id) => {
    set('attendee_ids',
      form.attendee_ids.includes(id)
        ? form.attendee_ids.filter(x => x !== id)
        : [...form.attendee_ids, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('Title is required');
    if (new Date(form.end_time) <= new Date(form.start_time))
      return toast.error('End time must be after start time');
    if (!form.attendee_ids || form.attendee_ids.length === 0)
      return toast.error('Please select at least one attendee for the group meeting');

    // Validation for new meetings: current and future only
    if (!isEdit) {
      const now = new Date();
      // Allow a 5-minute grace period for filling out the form
      const minValidTime = new Date(now.getTime() - 5 * 60000);
      if (new Date(form.start_time) < minValidTime) {
        return toast.error('Meetings cannot be scheduled in the past');
      }
    }

    setSaving(true);
    const payload = {
      title:        form.title,
      description:  form.description,
      location:     form.location,
      start_time:   toUTC(form.start_time),
      end_time:     toUTC(form.end_time),
      attendee_ids: form.attendee_ids,
    };

    try {
      if (isEdit) {
        await updateMeeting(meeting.id, payload);
        toast.success('Meeting updated');
      } else {
        await createMeeting(payload);
        toast.success('Meeting created');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save meeting');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this meeting?')) return;
    try {
      await deleteMeeting(meeting.id);
      toast.success('Meeting deleted');
      onDeleted?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 560, maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
              <CalendarDays size={17} />
            </div>
            <h2 className="modal-title">{isEdit ? 'Edit Meeting' : 'New Meeting'}</h2>
          </div>
          <button className="btn-close" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
          <form id="meeting-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input
                className="form-control" required type="text" autoFocus
                placeholder="e.g. Sprint Review" value={form.title}
                onChange={e => set('title', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="form-control" rows={2}
                placeholder="Meeting agenda or notes…"
                value={form.description}
                onChange={e => set('description', e.target.value)}
                style={{ resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group">
                <label className="form-label">
                  <Clock size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  Start ({tzAbbr()}) *
                </label>
                <input
                  className="form-control" type="datetime-local" required
                  value={form.start_time}
                  onChange={e => set('start_time', e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">
                  <Clock size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                  End ({tzAbbr()}) *
                </label>
                <input
                  className="form-control" type="datetime-local" required
                  value={form.end_time}
                  onChange={e => set('end_time', e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                <Video size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Virtual Meeting Room
              </label>
              {isEdit ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input 
                    className="form-control" 
                    readOnly 
                    value={`${window.location.origin}/meeting/${meeting.id}`} 
                    style={{ background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}
                  />
                  <button 
                    type="button" 
                    className="btn btn-primary" 
                    onClick={() => navigate(`/meeting/${meeting.id}`)}
                    style={{ padding: '0 16px', height: 38 }}
                  >
                    Join
                  </button>
                </div>
              ) : (
                <div style={{ padding: '10px 14px', background: 'var(--bg-secondary)', borderRadius: 8, fontSize: 12.5, color: 'var(--text-muted)', border: '1px dashed var(--border)' }}>
                  🎥 A secure video room link will be generated automatically when you save this meeting.
                </div>
              )}
            </div>
            
            <div className="form-group">
              <label className="form-label">
                <MapPin size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Physical Location (Optional)
              </label>
              <input
                className="form-control" type="text"
                placeholder="e.g. Conference Room B"
                value={form.location}
                onChange={e => set('location', e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <Users size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Attendees {form.attendee_ids.length > 0 && <span className="badge badge-purple" style={{ marginLeft: 6, fontSize: 10 }}>{form.attendee_ids.length}</span>}
              </label>
              <div style={{
                border: '1px solid var(--border)', borderRadius: 10,
                maxHeight: 180, overflowY: 'auto', padding: 8,
                background: 'var(--bg-secondary)',
                display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4,
              }}>
                {users.map(u => (
                  <label key={u.id} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
                    background: form.attendee_ids.includes(u.id) ? 'var(--accent-light)' : 'transparent',
                    border: `1px solid ${form.attendee_ids.includes(u.id) ? 'rgba(99,102,241,.3)' : 'transparent'}`,
                    transition: 'all .12s',
                  }}>
                    <input
                      type="checkbox" style={{ accentColor: 'var(--accent)' }}
                      checked={form.attendee_ids.includes(u.id)}
                      onChange={() => toggleAttendee(u.id)}
                    />
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>{u.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{u.role?.replace(/_/g, ' ')}</div>
                    </div>
                  </label>
                ))}
                {users.length === 0 && <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 8, gridColumn: 'span 2' }}>Loading users…</div>}
              </div>
            </div>

            <div style={{ padding: '10px 12px', background: 'var(--accent-light)', borderRadius: 8, border: '1px solid rgba(99,102,241,.2)', fontSize: 11.5, color: 'var(--text-muted)' }}>
              🌐 Times entered in <strong style={{ color: 'var(--accent)' }}>{tzAbbr()} ({Intl.DateTimeFormat().resolvedOptions().timeZone})</strong> — stored as UTC
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          {isEdit && (
            <button className="btn btn-ghost" onClick={handleDelete} style={{ color: 'var(--danger)', marginRight: 'auto' }}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" form="meeting-form" type="submit" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Update Meeting' : 'Create Meeting'}
          </button>
        </div>
      </div>
    </div>
  );
}
