import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { Video } from 'lucide-react';

export default function GlobalCallPopup() {
  const { socket } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [incomingCall, setIncomingCall] = useState(null);

  useEffect(() => {
    if (!socket) return;
    
    const handleIncomingCall = (data) => {
      // If we are already in the specific meeting room, ignore the call popup
      if (location.pathname === `/meeting/${data.meetingId}`) return;
      setIncomingCall(data);
    };

    socket.on('incoming_instant_call', handleIncomingCall);
    return () => {
      socket.off('incoming_instant_call', handleIncomingCall);
    };
  }, [socket, location.pathname]);

  if (!incomingCall) return null;

  return (
    <div className="modal-overlay" style={{ zIndex: 99999 }}>
      <div className="modal" style={{ width: 350, textAlign: 'center', padding: '30px', animation: 'scaleIn 0.2s ease-out' }}>
        <div style={{ width: 64, height: 64, background: 'var(--accent)', color: '#fff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', boxShadow: '0 0 0 6px rgba(99,102,241,0.2)' }}>
          <Video size={30} />
        </div>
        <h3 style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--text-primary)' }}>{incomingCall.fromUser.name} is calling...</h3>
        <p style={{ margin: '0 0 24px', fontSize: 13, color: 'var(--text-muted)' }}>{incomingCall.message || 'Incoming Video Meeting Call'}</p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button 
            className="btn btn-secondary" 
            onClick={() => setIncomingCall(null)}
            style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '10px 24px', flex: 1 }}>
            Decline
          </button>
          <button 
            className="btn btn-primary" 
            onClick={() => {
              navigate(`/meeting/${incomingCall.meetingId}`);
              setIncomingCall(null);
            }}
            style={{ background: '#10b981', color: '#fff', border: 'none', padding: '10px 24px', flex: 1 }}>
            Answer
          </button>
        </div>
      </div>
    </div>
  );
}
