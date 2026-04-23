import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWebRTC } from '../hooks/useWebRTC';
import ParticipantVideo from '../components/Meeting/ParticipantVideo';
import { Mic, MicOff, Video, VideoOff, MonitorUp, Hand, Smile, Phone, UserPlus, X } from 'lucide-react';
import api from '../api/axiosInstance';
import toast from 'react-hot-toast';

export default function MeetingRoom() {
  const { id: meetingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // State
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [users, setUsers] = useState([]);
  const [inviteUserId, setInviteUserId] = useState('');

  // WebRTC Hook handles the heavy lifting
  const {
    localStream,
    peers,
    isMuted,
    isVideoOff,
    isScreenSharing,
    isHandRaised,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    toggleHand,
    sendReaction,
    leaveMeeting,
  } = useWebRTC(meetingId, user);

  const EMOJIS = ['👍', '👎', '👏', '😂', '🎉', '❤️'];

  const handleLeave = () => {
    leaveMeeting();
    navigate('/calendar');
    toast.success('Left meeting');
  };

  const handleEmojiClick = (emoji) => {
    sendReaction(emoji);
    setShowEmojiPicker(false);
  };

  useEffect(() => {
    if (showInviteModal && users.length === 0) {
      api.get('/users?limit=200').then(res => {
        setUsers(res.data?.data || res.data || []);
      }).catch(err => console.error(err));
    }
  }, [showInviteModal]);

  const handleInvite = async () => {
    if (!inviteUserId) return toast.error('Select a user to invite');
    try {
      await api.post(`/calendar/meetings/${meetingId}/invite`, { attendee_id: inviteUserId });
      toast.success('Invitation sent!');
      setShowInviteModal(false);
      setInviteUserId('');
    } catch (err) {
      toast.error('Failed to send invite');
    }
  };

  // Extract array of remote streams to calculate grid sizes
  const peerList = Object.entries(peers);
  const totalParticipants = peerList.length + 1; // +1 for local User

  const localSharing = isScreenSharing;
  const remoteSharingPeerEntry = peerList.find(([_, p]) => p.isScreenSharing);
  const isSomeoneSharing = localSharing || !!remoteSharingPeerEntry;

  // Calculate CSS Grid columns
  let gridCols = 1;
  if (!isSomeoneSharing) {
    if (totalParticipants >= 2 && totalParticipants <= 4) gridCols = 2;
    if (totalParticipants >= 5 && totalParticipants <= 9) gridCols = 3;
    if (totalParticipants > 9) gridCols = 4;
  }

  return (
    <div className="meeting-room" style={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column', backgroundColor: '#0f172a' }}>

      {/* Header */}
      <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e293b', borderBottom: '1px solid #334155' }}>
        <h2 style={{ color: '#fff', fontSize: 18, fontWeight: 700, margin: 0 }}>Meeting Room</h2>
        <div style={{ color: '#94a3b8', fontSize: 13, fontWeight: 600 }}>ID: {meetingId} • {totalParticipants} Participant(s)</div>
      </div>

      {/* Video Grid */}
      <div style={{ flex: 1, padding: 16, overflow: 'hidden', display: 'flex', flexDirection: isSomeoneSharing ? 'row' : 'column', gap: 16 }}>
        {isSomeoneSharing ? (
          <>
            {/* Large Screen Share */}
            <div style={{ flex: 1, background: '#000', borderRadius: 12, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {localSharing ? (
                <ParticipantVideo stream={localStream} name={`${user?.name || 'You'} (Screen)`} isLocal={true} />
              ) : (
                <ParticipantVideo stream={remoteSharingPeerEntry[1].stream} name={`${remoteSharingPeerEntry[1].name}'s Screen`} isLocal={false} />
              )}
            </div>

            {/* Small Column for others */}
            <div style={{ width: 280, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', paddingRight: 4 }}>
              {!localSharing && (
                <div style={{ height: 180, flexShrink: 0 }}>
                  <ParticipantVideo stream={localStream} name={user?.name || 'You'} isLocal={true} isMuted={isMuted} isHandRaised={isHandRaised} />
                </div>
              )}
              {peerList.map(([socketId, peer]) => {
                if (peer.isScreenSharing) return null; // already in big window
                return (
                  <div key={socketId} style={{ height: 180, flexShrink: 0 }}>
                    <ParticipantVideo stream={peer.stream} name={peer.name} isLocal={false} isMuted={peer.isMuted} isHandRaised={peer.isHandRaised} emoji={peer.emoji} />
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', overflowY: 'auto' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
                gap: 16,
                width: '100%',
                maxWidth: 1200,
                maxHeight: '100%'
              }}
            >
              <ParticipantVideo
                stream={localStream}
                name={user?.name || 'You'}
                isLocal={true}
                isMuted={isMuted}
                isHandRaised={isHandRaised}
                emoji={null}
              />

              {peerList.map(([socketId, peer]) => (
                <ParticipantVideo
                  key={socketId}
                  stream={peer.stream}
                  name={peer.name}
                  isLocal={false}
                  isMuted={peer.isMuted}
                  isHandRaised={peer.isHandRaised}
                  emoji={peer.emoji}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Control Bar */}
      <div style={{ height: 80, backgroundColor: '#1e293b', borderTop: '1px solid #334155', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16 }}>

        <button
          className="btn-meeting-control"
          onClick={toggleAudio}
          style={{ backgroundColor: isMuted ? '#ef4444' : '#334155', color: '#fff' }}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
        </button>

        <button
          className="btn-meeting-control"
          onClick={toggleVideo}
          style={{ backgroundColor: isVideoOff ? '#ef4444' : '#334155', color: '#fff' }}
          title={isVideoOff ? 'Start Video' : 'Stop Video'}
        >
          {isVideoOff ? <VideoOff size={22} /> : <Video size={22} />}
        </button>

        <button
          className="btn-meeting-control"
          onClick={toggleScreenShare}
          style={{ backgroundColor: isScreenSharing ? 'var(--accent)' : '#334155', color: '#fff' }}
          title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
        >
          <MonitorUp size={22} />
        </button>

        <button
          className="btn-meeting-control"
          onClick={toggleHand}
          style={{ backgroundColor: isHandRaised ? '#f59e0b' : '#334155', color: '#fff' }}
          title={isHandRaised ? 'Lower Hand' : 'Raise Hand'}
        >
          <Hand size={22} />
        </button>

        <div style={{ position: 'relative' }}>
          <button
            className="btn-meeting-control"
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            style={{ backgroundColor: '#334155', color: '#fff' }}
            title="React"
          >
            <Smile size={22} />
          </button>

          {/* Emoji Popup */}
          {showEmojiPicker && (
            <div style={{ position: 'absolute', bottom: '120%', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8, padding: 8, display: 'flex', gap: 8, boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
              {EMOJIS.map(emoji => (
                <button
                  key={emoji}
                  onClick={() => handleEmojiClick(emoji)}
                  style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', padding: 4, transition: 'transform .1s' }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.2)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ width: 1, height: 40, backgroundColor: '#334155', margin: '0 8px' }} />

        {/* Invite Participant Button */}
        <button
          className="btn-meeting-control"
          onClick={() => setShowInviteModal(true)}
          style={{ backgroundColor: '#334155', color: '#fff' }}
          title="Invite Participant"
        >
          <UserPlus size={22} />
        </button>

        <button
          className="btn-meeting-control"
          onClick={handleLeave}
          style={{ backgroundColor: '#ef4444', color: '#fff', marginLeft: 8 }}
          title="Leave Meeting"
        >
          <Phone size={22} style={{ transform: 'rotate(135deg)' }} />
        </button>
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="modal-overlay" onClick={() => setShowInviteModal(false)} style={{ zIndex: 1000 }}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 className="modal-title">Invite to Meeting</h2>
              <button className="btn-close" onClick={() => setShowInviteModal(false)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="form-group full">
                <label className="form-label">Select Employee</label>
                <select className="form-control" value={inviteUserId} onChange={e => setInviteUserId(e.target.value)}>
                  <option value="">-- Choose someone --</option>
                  {users.filter(u => u.id !== user.id).map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.role?.replace('_', ' ') || 'User'})</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowInviteModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleInvite}>Send Invite</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
