import { useState, useEffect } from 'react';
import { X, UserPlus, Trash2 } from 'lucide-react';
import api from '../../api/axiosInstance';
import toast from 'react-hot-toast';

export default function ManageGroupModal({ group, onClose }) {
  const [members, setMembers]       = useState([]);
  const [allUsers, setAllUsers]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newCanRead, setNewCanRead]   = useState(true);
  const [newCanWrite, setNewCanWrite] = useState(true);

  useEffect(() => { fetchData(); }, [group.id]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [membersRes, usersRes] = await Promise.all([
        api.get(`/groups/${group.id}/members`),
        api.get('/users?limit=1000'),
      ]);
      setMembers(membersRes.data || []);
      setAllUsers(usersRes.data?.data || usersRes.data || []);
    } catch { toast.error('Failed to load group details'); }
    finally { setLoading(false); }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedUserId) return;
    try {
      await api.post(`/groups/${group.id}/members`, { userId: selectedUserId, can_read: newCanRead, can_write: newCanWrite });
      toast.success('Member added');
      setSelectedUserId(''); setNewCanRead(true); setNewCanWrite(true); fetchData();
    } catch { toast.error('Failed to add member'); }
  };

  const handleUpdatePermission = async (userId, field, value) => {
    try {
      const member = members.find(m => m.user_id === userId);
      await api.post(`/groups/${group.id}/members`, {
        userId,
        can_read:  field === 'can_read'  ? value : member.can_read,
        can_write: field === 'can_write' ? value : member.can_write,
      });
      fetchData();
    } catch { toast.error('Failed to update permissions'); }
  };

  const handleRemoveMember = async (userId) => {
    if (!window.confirm('Remove this member?')) return;
    try { await api.delete(`/groups/${group.id}/members/${userId}`); toast.success('Member removed'); fetchData(); }
    catch { toast.error('Failed to remove member'); }
  };

  const availableUsers = allUsers.filter(u => !members.some(m => m.user_id === u.id));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 620, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Manage Group</h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{group.name}</div>
          </div>
          <button className="btn-close" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>Loading…</div>
          ) : (
            <>
              {/* Add Member */}
              <div style={{ marginBottom: 24, padding: '16px', background: 'var(--bg-secondary)', borderRadius: 10, border: '1px solid var(--border)' }}>
                <h4 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Add Member</h4>
                <form onSubmit={handleAddMember} style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 200px' }}>
                    <label className="form-label">Select User</label>
                    <select className="form-control" value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)}>
                      <option value="">-- Select --</option>
                      {availableUsers.map(u => (
                        <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                      ))}
                    </select>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={newCanRead} onChange={e => setNewCanRead(e.target.checked)} /> Can Read
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={newCanWrite} onChange={e => setNewCanWrite(e.target.checked)} /> Can Write
                  </label>
                  <button type="submit" disabled={!selectedUserId} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserPlus size={15} /> Add
                  </button>
                </form>
              </div>

              {/* Members Table */}
              <h4 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                Current Members ({members.length})
              </h4>
              <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>
                      {['Name', 'Read', 'Write', 'Actions'].map((h, i) => (
                        <th key={h} style={{
                          padding: '11px 14px', fontWeight: 700, fontSize: 10.5,
                          textTransform: 'uppercase', letterSpacing: '.7px',
                          color: 'var(--text-muted)', background: 'var(--table-head-bg)',
                          textAlign: i > 0 ? 'center' : 'left',
                          borderBottom: '1px solid var(--border)',
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map(m => (
                      <tr key={m.user_id} style={{ borderTop: '1px solid var(--border)' }}>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{m.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.email}</div>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <input type="checkbox" checked={m.can_read === 1 || m.can_read === true}
                            onChange={e => handleUpdatePermission(m.user_id, 'can_read', e.target.checked)}
                            style={{ cursor: 'pointer', accentColor: 'var(--accent)' }}
                          />
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <input type="checkbox" checked={m.can_write === 1 || m.can_write === true}
                            onChange={e => handleUpdatePermission(m.user_id, 'can_write', e.target.checked)}
                            style={{ cursor: 'pointer', accentColor: 'var(--accent)' }}
                          />
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <button
                            onClick={() => handleRemoveMember(m.user_id)}
                            className="btn-icon"
                            style={{ color: 'var(--danger)' }}
                            title="Remove Member"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {members.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                          No members yet. Add someone above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
