import { useEffect, useRef, useState, useCallback } from 'react';
import { useSocket } from '../context/SocketContext';
import toast from 'react-hot-toast';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
};

export function useWebRTC(meetingId, user) {
  const { socket } = useSocket();

  // State for rendering UI
  const [peers, setPeers] = useState({}); // { socketId: { stream, name, isMuted, isVideoOff, isHandRaised, emoji } }
  const [localStream, setLocalStream] = useState(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);

  // Refs for underlying WebRTC connections
  const peersRef = useRef({}); // { socketId: RTCPeerConnection }
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const isUnmounted = useRef(false);

  useEffect(() => {
    isUnmounted.current = false;
    return () => { isUnmounted.current = true; };
  }, []);

  // --- Initial Media Setup ---
  const startLocalStream = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 24, max: 30 }
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      if (isUnmounted.current) {
        stream.getTracks().forEach(track => track.stop());
        return null;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      // Default all to off if preferred, but usually they start on.
      setIsMuted(!stream.getAudioTracks()[0]?.enabled);
      setIsVideoOff(!stream.getVideoTracks()[0]?.enabled);
      return stream;
    } catch (err) {
      toast.error('Failed to access camera/microphone.');
      console.error(err);
      return null;
    }
  }, []);

  // --- WebRTC Logic ---
  const createPeerConnection = useCallback(
    (targetSocketId, targetUserId, targetName, caller) => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      peersRef.current[targetSocketId] = pc;

      // Add Local Tracks to PC
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      // Handle ICE candidates
      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('webrtc_ice_candidate_meeting', {
            targetSocketId,
            candidate: event.candidate,
            fromUserId: user.id,
          });
        }
      };

      // Receives remote audio/video tracks
      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        setPeers((prev) => {
          const newPeers = { ...prev };
          if (!newPeers[targetSocketId]) {
            newPeers[targetSocketId] = { name: targetName, stream: remoteStream };
          } else {
            newPeers[targetSocketId].stream = remoteStream;
          }
          return newPeers;
        });
      };

      pc.onconnectionstatechange = () => {
        if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
          removePeer(targetSocketId);
        }
      };

      if (caller && socket) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            socket.emit('webrtc_offer_meeting', {
              targetSocketId,
              signalData: pc.localDescription,
              fromUserId: user.id,
              name: user.name,
            });
          })
          .catch((err) => console.error('Error creating offer:', err));
      }

      return pc;
    },
    [socket, user]
  );

  const removePeer = useCallback((socketId) => {
    if (peersRef.current[socketId]) {
      peersRef.current[socketId].close();
      delete peersRef.current[socketId];
    }
    setPeers((prev) => {
      const newPeers = { ...prev };
      delete newPeers[socketId];
      return newPeers;
    });
  }, []);

  // --- Socket Effects ---
  useEffect(() => {
    if (!socket || !meetingId || !user) return;

    const streamPromise = startLocalStream().then((stream) => {
      if (stream) {
        // Broadcast arrival
        socket.emit('join_meeting_room', { meetingId, name: user.name });
      }
    });

    const handleUserJoined = ({ socketId, name }) => {
      console.log('Peer joined:', name);
      // New peer joined, we initiate an offer
      createPeerConnection(socketId, null, name, true);
    };

    const handleReceiveOffer = async ({ signalData, fromSocketId, name }) => {
      console.log('Received offer from:', name);
      // Ensure we have a peer connection for them
      let pc = peersRef.current[fromSocketId];
      if (!pc) {
        pc = createPeerConnection(fromSocketId, null, name, false);
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(signalData));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc_answer_meeting', {
          targetSocketId: fromSocketId,
          signalData: answer,
          fromUserId: user.id,
        });

        // Initialize state for them
        setPeers((prev) => ({
          ...prev,
          [fromSocketId]: { ...prev[fromSocketId], name },
        }));
      } catch (err) {
        console.error('Error handling answer:', err);
      }
    };

    const handleReceiveAnswer = async ({ signalData, fromSocketId }) => {
      const pc = peersRef.current[fromSocketId];
      if (pc) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(signalData));
        } catch (err) {
          console.error('Error handling remote description:', err);
        }
      }
    };

    const handleNewICECandidate = async ({ candidate, fromSocketId }) => {
      const pc = peersRef.current[fromSocketId];
      if (pc && candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (e) {
          console.error('Error adding ICE candidate', e);
        }
      }
    };

    const handleActionReceived = ({ socketId, action, value }) => {
      setPeers((prev) => {
        if (!prev[socketId]) return prev;
        const p = { ...prev[socketId] };
        if (action === 'toggle_audio') p.isMuted = !value;
        if (action === 'toggle_video') p.isVideoOff = !value;
        if (action === 'raise_hand') p.isHandRaised = value;
        if (action === 'reaction_emoji') p.emoji = value; // Needs timeout clearing in UI
        if (action === 'toggle_screen_share') p.isScreenSharing = value;
        return { ...prev, [socketId]: p };
      });
    };

    const handleUserLeft = ({ socketId }) => {
      removePeer(socketId);
    };

    socket.on('user_joined_meeting', handleUserJoined);
    socket.on('webrtc_offer_meeting', handleReceiveOffer);
    socket.on('webrtc_answer_meeting', handleReceiveAnswer);
    socket.on('webrtc_ice_candidate_meeting', handleNewICECandidate);
    socket.on('meeting_action_received', handleActionReceived);
    socket.on('user_left_meeting', handleUserLeft);

    return () => {
      socket.off('user_joined_meeting', handleUserJoined);
      socket.off('webrtc_offer_meeting', handleReceiveOffer);
      socket.off('webrtc_answer_meeting', handleReceiveAnswer);
      socket.off('webrtc_ice_candidate_meeting', handleNewICECandidate);
      socket.off('meeting_action_received', handleActionReceived);
      socket.off('user_left_meeting', handleUserLeft);

      // Clean up connections and local cam
      isUnmounted.current = true;
      Object.keys(peersRef.current).forEach((id) => removePeer(id));
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((track) => {
          track.onended = null; // Remove listener to avoid toggling camera back on
          track.stop();
        });
        screenStreamRef.current = null;
      }
      socket.emit('leave_meeting_room', { meetingId });
    };
  }, [socket, meetingId, user, createPeerConnection, removePeer, startLocalStream]);


  // --- Controls Actions ---
  const broadcastAction = (action, value) => {
    if (socket) {
      socket.emit('meeting_action', { meetingId, action, value });
    }
  };

  const toggleAudio = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
        broadcastAction('toggle_audio', audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
        broadcastAction('toggle_video', videoTrack.enabled);
      }
    }
  };

  const toggleScreenShare = async () => {
    if (isUnmounted.current) return;
    if (screenStreamRef.current) {
      // Stop screen sharing, switch back to camera
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => {
          t.onended = null;
          t.stop();
        });
        screenStreamRef.current = null;
      }

      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640, max: 1280 },
            height: { ideal: 480, max: 720 },
            frameRate: { ideal: 24, max: 30 }
          }
        });
        if (isUnmounted.current) {
          camStream.getTracks().forEach(track => track.stop());
          return;
        }

        const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
        if (oldVideoTrack) localStreamRef.current.removeTrack(oldVideoTrack);

        localStreamRef.current.addTrack(camStream.getVideoTracks()[0]);
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

        // Replace track on all Peer Connections
        Object.values(peersRef.current).forEach(pc => {
          const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender) sender.replaceTrack(camStream.getVideoTracks()[0]);
        });

        setIsScreenSharing(false);
        broadcastAction('toggle_screen_share', false);
      } catch (err) {
        console.error('Error switching back to camera', err);
      }
    } else {
      // Start screen sharing
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 15, max: 30 }
          }
        });
        screenStreamRef.current = screenStream;

        const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
        const screenVideoTrack = screenStream.getVideoTracks()[0];

        if (oldVideoTrack) {
          localStreamRef.current.removeTrack(oldVideoTrack);
          oldVideoTrack.stop(); // Stop camera while sharing screen
        }

        localStreamRef.current.addTrack(screenVideoTrack);
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

        // Replace track on all Peer Connections
        Object.values(peersRef.current).forEach(pc => {
          const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender) sender.replaceTrack(screenVideoTrack);
        });

        // If user stops sharing via browser default stop button
        screenVideoTrack.onended = () => {
          if (!isUnmounted.current) toggleScreenShare(); // Toggle back
        };

        setIsScreenSharing(true);
        broadcastAction('toggle_screen_share', true);
      } catch (err) {
        console.error('Failed to get screen context', err);
      }
    }
  };

  const toggleHand = () => {
    setIsHandRaised(prev => {
      broadcastAction('raise_hand', !prev);
      return !prev;
    });
  };

  const sendReaction = (emoji) => {
    broadcastAction('reaction_emoji', emoji);
    // UI will simulate throwing the reaction locally
  };

  const leaveMeeting = useCallback(() => {
    isUnmounted.current = true;
    Object.keys(peersRef.current).forEach((id) => removePeer(id));
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      screenStreamRef.current = null;
    }
    if (socket) {
      socket.emit('leave_meeting_room', { meetingId });
    }
  }, [socket, meetingId, removePeer]);

  return {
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
  };
}
