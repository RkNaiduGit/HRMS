import { useEffect, useRef, useState } from 'react';
import { MicOff, Hand } from 'lucide-react';

export default function ParticipantVideo({ stream, name, isLocal, isMuted, isHandRaised, emoji }) {
  const videoRef = useRef(null);
  const [reactions, setReactions] = useState([]);

  // Attach stream to video element
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  // Handle Emoji reactions floating up
  useEffect(() => {
    if (emoji) {
      const id = Date.now();
      setReactions(prev => [...prev, { id, emoji }]);
      // Clear after animation
      setTimeout(() => {
        setReactions(prev => prev.filter(r => r.id !== id));
      }, 3000);
    }
  }, [emoji]);

  return (
    <div className="participant-video-container" style={{ position: 'relative', overflow: 'hidden', borderRadius: 12, background: '#000', display: 'flex', flexDirection: 'column' }}>

      {/* Fallback if no video stream */}
      {!stream && (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e293b' }}>
          <div style={{ width: 60, height: 60, borderRadius: '50%', backgroundColor: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 24, fontWeight: 'bold' }}>
            {name?.charAt(0).toUpperCase()}
          </div>
        </div>
      )}

      {/* Video Element */}
      {stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal} // Always mute our own feedback loop
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}

      {/* Name and Mic Status Overlay */}
      <div style={{ position: 'absolute', bottom: 12, left: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
        <div style={{ background: 'rgba(0,0,0,0.6)', padding: '4px 10px', borderRadius: 8, fontSize: 13, color: '#fff', fontWeight: 600, display: 'flex', gap: 6, alignItems: 'center' }}>
          {name} {isLocal && '(You)'}
          {isMuted && <MicOff size={14} color="#ef4444" />}
        </div>
      </div>

      {/* Hand Raised Overlay */}
      {isHandRaised && (
        <div style={{ position: 'absolute', top: 12, right: 12, background: 'var(--accent)', padding: 8, borderRadius: 8, color: '#fff', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>
          <Hand size={20} />
        </div>
      )}

      {/* Floating Reactions */}
      <div style={{ position: 'absolute', bottom: 40, left: 20, pointerEvents: 'none' }}>
        {reactions.map(r => (
          <div key={r.id} className="floating-emoji" style={{ fontSize: 32, position: 'absolute', bottom: 0, animation: 'floatUp 3s ease-in forwards' }}>
            {r.emoji}
          </div>
        ))}
      </div>
    </div>
  );
}
