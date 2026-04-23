import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Users, User, Plus, X, Shield, MessageSquare, Video, ChevronLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../api/axiosInstance';
import { createInstantMeeting } from '../api/calendar';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';
import ManageGroupModal from '../components/Admin/ManageGroupModal';

export default function Chat() {
  const { user } = useAuth();
  const { socket, clearUnread } = useSocket();

  const [contacts, setContacts]   = useState([]);
  const [groups, setGroups]       = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages]   = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading]     = useState(false);
  const messagesEndRef = useRef(null);

  const [showGroupModal, setShowGroupModal]   = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const [newGroupName, setNewGroupName]       = useState('');

  const navigate = useNavigate();

  const [initiatingVideoCall, setInitiatingVideoCall] = useState(false);

  const isAdmin = ['super_admin', 'admin'].includes(user?.role);

  useEffect(() => { fetchContacts(); clearUnread(); }, []);

  useEffect(() => {
    if (!socket) return;
    const handleReceive = (msg) => {
      if (activeChat?.type === 'user' && (msg.sender_id === activeChat.id || msg.receiver_id === activeChat.id)) {
        setMessages(prev => [...prev, msg]); markAsRead(msg.sender_id);
      } else { fetchContacts(); }
    };
    const handleReceiveGroup = (msg) => {
      if (activeChat?.type === 'group' && msg.group_id === activeChat.id) setMessages(prev => [...prev, msg]);
      else fetchContacts();
    };

    socket.on('receive_message', handleReceive);
    socket.on('receive_group_message', handleReceiveGroup);
    return () => {
      socket.off('receive_message', handleReceive);
      socket.off('receive_group_message', handleReceiveGroup);
    };
  }, [socket, activeChat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchContacts = async () => {
    try {
      const res = await api.get('/messages/contacts');
      setContacts(res.data.users || []);
      setGroups(res.data.groups || []);
    } catch { toast.error('Failed to load contacts'); }
  };

  const loadChat = async (contact, type) => {
    setActiveChat({ ...contact, type });
    setLoading(true); setMessages([]);
    try {
      let res;
      if (type === 'user') { res = await api.get(`/messages/direct/${contact.id}`); markAsRead(contact.id); }
      else { res = await api.get(`/messages/group/${contact.id}`); if (socket) socket.emit('join_group', contact.id); }
      setMessages(res.data || []); clearUnread();
    } catch { toast.error('Failed to load messages'); setActiveChat(null); }
    finally { setLoading(false); }
  };

  const markAsRead = async (senderId) => {
    try { 
      await api.put('/messages/read', { senderId }); 
      fetchContacts();
    } catch {}
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChat) return;
    if (activeChat.type === 'group' && activeChat.can_write === 0) return;
    try {
      const endpoint = activeChat.type === 'user'
        ? `/messages/direct/${activeChat.id}`
        : `/messages/group/${activeChat.id}`;
      await api.post(endpoint, { content: newMessage });
      setNewMessage('');
    } catch { toast.error('Failed to send message'); }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      await api.post('/groups', { name: newGroupName });
      toast.success('Group created');
      setShowGroupModal(false); setNewGroupName(''); fetchContacts();
    } catch { toast.error('Failed to create group'); }
  };

  const fmtTime = (ts) => {
    try { return formatDistanceToNow(new Date(ts), { addSuffix: true }); } catch { return ''; }
  };

  const handleInitiateVideoCall = async () => {
    if (!activeChat || activeChat.type !== 'user' || initiatingVideoCall) return;
    setInitiatingVideoCall(true);
    try {
      const res = await createInstantMeeting(activeChat.id);
      navigate(`/meeting/${res.data.id}`);
    } catch { 
      toast.error('Failed to initiate video call');
      setInitiatingVideoCall(false);
    }
  };

  /* ── Shared style objects (all use CSS vars) ── */
  const panelBg   = 'var(--card-bg)';
  const borderCol = 'var(--border)';
  const hoverBg   = 'var(--hover-row)';
  const accentBg  = 'var(--accent-light)';

  const contactRow = (isActive) => ({
    padding: '11px 18px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12,
    background: isActive ? accentBg : 'transparent',
    borderLeft: `3px solid ${isActive ? 'var(--accent)' : 'transparent'}`,
    transition: 'all .15s',
  });

  const avatarStyle = (isGroup) => ({
    width: 38, height: 38, borderRadius: '50%', flexShrink: 0,
    background: isGroup ? 'var(--accent-light)' : 'var(--bg-secondary)',
    color: isGroup ? 'var(--accent)' : 'var(--text-secondary)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid var(--border)',
  });

  return (
    <div className="chat-container">

      {/* ── LEFT PANEL: Contacts & Groups ── */}
      <div className={`chat-sidebar ${activeChat ? 'hidden-on-mobile' : ''}`} style={{ borderRight: `1px solid ${borderCol}` }}>

        {/* Panel header */}
        <div style={{ padding: '18px 18px 14px', borderBottom: `1px solid ${borderCol}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0, color: 'var(--text-primary)', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Chats
          </h2>
          {isAdmin && (
            <button
              onClick={() => setShowGroupModal(true)}
              title="Create Group"
              style={{ background: 'var(--accent-light)', border: 'none', color: 'var(--accent)', cursor: 'pointer', width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Plus size={16} />
            </button>
          )}
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {groups.length > 0 && (
            <div style={{ padding: '12px 18px 6px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Groups
            </div>
          )}
          {groups.map(g => (
            <div key={`g-${g.id}`} onClick={() => loadChat(g, 'group')} style={contactRow(activeChat?.id === g.id && activeChat?.type === 'group')}>
              <div style={avatarStyle(true)}><Users size={18} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{!g.can_read ? 'Read-only access' : 'Group Chat'}</div>
              </div>
            </div>
          ))}

          <div style={{ padding: '12px 18px 6px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>
            Direct Messages
          </div>
          {contacts.map(c => (
            <div key={`u-${c.id}`} onClick={() => loadChat(c, 'user')} style={contactRow(activeChat?.id === c.id && activeChat?.type === 'user')}>
              <div style={avatarStyle(false)}><User size={18} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  {c.name}
                  {c.unread_count > 0 && (
                    <span style={{ backgroundColor: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 10, lineHeight: 1 }}>
                      {c.unread_count}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.role?.replace(/_/g, ' ')}</div>
              </div>
            </div>
          ))}

          {contacts.length === 0 && groups.length === 0 && (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No contacts available
            </div>
          )}
        </div>
      </div>

      {/* ── MAIN CHAT AREA ── */}
      <div className={`chat-main ${!activeChat ? 'hidden-on-mobile' : ''}`}>
        {activeChat ? (
          <>
            {/* Chat header */}
            <div style={{
              height: 66, background: panelBg, borderBottom: `1px solid ${borderCol}`,
              display: 'flex', alignItems: 'center', padding: '0 22px',
              justifyContent: 'space-between', flexShrink: 0,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {/* Back button for mobile */}
                <button 
                  onClick={() => setActiveChat(null)}
                  className="btn-icon show-on-mobile"
                  style={{ marginRight: 8, border: 'none', background: 'transparent' }}
                >
                  <ChevronLeft size={20} />
                </button>
                <div style={avatarStyle(activeChat.type === 'group')}>
                  {activeChat.type === 'group' ? <Users size={18} /> : <User size={18} />}
                </div>
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 14 }}>{activeChat.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{activeChat.type === 'group' ? 'Group Chat' : activeChat.role?.replace(/_/g, ' ')}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {activeChat.type === 'user' && (
                  <button
                    onClick={handleInitiateVideoCall}
                    disabled={initiatingVideoCall}
                    title="Video Call"
                    style={{
                      background: 'var(--bg-secondary)', border: `1px solid ${borderCol}`,
                      width: 36, height: 36, borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: initiatingVideoCall ? 'var(--text-muted)' : 'var(--accent)', cursor: initiatingVideoCall ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <Video size={17} />
                  </button>
                )}
                {isAdmin && activeChat.type === 'group' && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setShowManageModal(true)}>
                    <Shield size={14} /> Manage
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
              {loading ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: 24, fontSize: 13 }}>
                  Loading messages…
                </div>
              ) : messages.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: 48, fontSize: 13 }}>
                  No messages yet. Start the conversation! 👋
                </div>
              ) : (
                messages.map((m, i) => {
                  const isMine = m.sender_id === user.id;
                  return (
                    <div key={m.id || i} style={{ display: 'flex', flexDirection: 'column', alignItems: isMine ? 'flex-end' : 'flex-start', marginBottom: 14 }}>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 4, marginLeft: 4, marginRight: 4 }}>
                        {!isMine && <strong style={{ color: 'var(--text-secondary)', marginRight: 6 }}>{m.sender_name}</strong>}
                        {fmtTime(m.created_at)}
                      </div>
                      <div style={{
                        maxWidth: '68%', padding: '10px 16px', borderRadius: 16, fontSize: 13.5, lineHeight: 1.55,
                        background: isMine ? 'var(--accent)' : 'var(--card-bg)',
                        color: isMine ? '#fff' : 'var(--text-primary)',
                        border: isMine ? 'none' : `1px solid ${borderCol}`,
                        borderBottomRightRadius: isMine ? 4 : 16,
                        borderBottomLeftRadius: isMine ? 16 : 4,
                        boxShadow: 'var(--shadow-xs)',
                      }}>
                        {m.content}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input bar */}
            <div style={{ padding: '16px 20px', background: panelBg, borderTop: `1px solid ${borderCol}`, flexShrink: 0 }}>
              {(activeChat.type === 'group' && activeChat.can_write === 0) ? (
                <div style={{
                  textAlign: 'center', padding: '10px', color: 'var(--text-muted)',
                  background: 'var(--bg-secondary)', borderRadius: 8,
                  border: `1px solid ${borderCol}`, fontSize: 13,
                }}>
                  🔒 You do not have permission to send messages in this group.
                </div>
              ) : (
                <form onSubmit={handleSend} style={{ display: 'flex', gap: 10 }}>
                  <input
                    type="text"
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    placeholder="Type your message…"
                    style={{
                      flex: 1, padding: '11px 18px',
                      border: `1px solid ${borderCol}`, borderRadius: 24,
                      outline: 'none',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: 13.5,
                      transition: 'border-color .2s',
                    }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                  />
                  <button
                    type="submit"
                    disabled={!newMessage.trim()}
                    style={{
                      background: newMessage.trim() ? 'var(--accent)' : 'var(--border)',
                      color: '#fff', border: 'none',
                      width: 46, height: 46, borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      cursor: newMessage.trim() ? 'pointer' : 'not-allowed',
                      transition: 'background .2s',
                      flexShrink: 0,
                    }}
                  >
                    <Send size={17} style={{ transform: 'translateX(-1px) translateY(1px)' }} />
                  </button>
                </form>
              )}
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', gap: 12 }}>
            <MessageSquare size={48} style={{ opacity: 0.25 }} />
            <p style={{ fontSize: 15, fontWeight: 500 }}>Select a contact or group to start chatting</p>
          </div>
        )}
      </div>

      {/* ── Create Group Modal ── */}
      {showGroupModal && (
        <div className="modal-overlay" onClick={() => setShowGroupModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 className="modal-title">Create Chat Group</h2>
              <button className="btn-close" onClick={() => setShowGroupModal(false)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <form id="cg-form" onSubmit={handleCreateGroup}>
                <div className="form-group">
                  <label className="form-label">Group Name *</label>
                  <input
                    type="text" required className="form-control"
                    value={newGroupName} onChange={e => setNewGroupName(e.target.value)}
                    autoFocus placeholder="e.g. Engineering Team"
                  />
                </div>
              </form>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowGroupModal(false)}>Cancel</button>
              <button className="btn btn-primary" form="cg-form" type="submit" disabled={!newGroupName.trim()}>Create Group</button>
            </div>
          </div>
        </div>
      )}

      {showManageModal && activeChat && (
        <ManageGroupModal group={activeChat} onClose={() => setShowManageModal(false)} />
      )}

    </div>
  );
}
