const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

function initSocket(server, allowedOrigins) {
  const io = new Server(server, {
    pingTimeout: 60000,
    pingInterval: 25000,
    cors: {
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(new Error(`CORS policy: Origin '${origin}' not allowed.`));
      },
      credentials: true
    }
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication error'));
    
    jwt.verify(token, process.env.JWT_SECRET || 'secret123', (err, decoded) => {
      if (err) return next(new Error('Authentication error'));
      socket.user = decoded; // { id, role, email }
      next();
    });
  });

  io.on('connection', (socket) => {
    console.log(`[Socket] User connected: ${socket.user.id} (${socket.user.role})`);
    
    // Join a personal room to receive direct messages
    socket.join(`user_${socket.user.id}`);

    socket.on('join_group', (groupId) => {
      // Typically, verify if user belongs to group first
      socket.join(`group_${groupId}`);
    });
    
    socket.on('leave_group', (groupId) => {
      socket.leave(`group_${groupId}`);
    });

    // --- WebRTC Video Chat Signaling ---
    socket.on('call_user', (data) => {
      // data: { userToCall: id, signalData: offer, from: id, name: string }
      socket.to(`user_${data.userToCall}`).emit('incoming_call', {
        signal: data.signalData,
        from: data.from,
        name: data.name
      });
    });

    socket.on('answer_call', (data) => {
      // data: { to: caller_id, signal: answer }
      socket.to(`user_${data.to}`).emit('call_accepted', data.signal);
    });

    // For Trickle ICE architecture
    socket.on('ice_candidate', (data) => {
      // data: { candidate, to: id }
      socket.to(`user_${data.to}`).emit('ice_candidate', data.candidate);
    });

    socket.on('end_call', (data) => {
      // data: { to: participant_id }
      socket.to(`user_${data.to}`).emit('call_ended');
    });

    // ─── Group Video Meetings (WebRTC Mesh) ─────────────────────────────
    
    // Track which meeting room a user is currently in (to clean up on disconnect)
    socket.on('join_meeting_room', ({ meetingId, name }) => {
      const roomName = `meeting_${meetingId}`;
      socket.join(roomName);
      socket.currentMeetingRoom = roomName;
      socket.userName = name;
      
      // Tell others in the room that someone joined
      socket.to(roomName).emit('user_joined_meeting', { 
        userId: socket.user.id, 
        name,
        socketId: socket.id
      });
    });

    // A user in the room wants to get a list of current participants (optional)
    // Often we just rely on `user_joined_meeting` to trigger a peer connection.
    
    socket.on('webrtc_offer_meeting', ({ targetSocketId, signalData, fromUserId, name }) => {
      socket.to(targetSocketId).emit('webrtc_offer_meeting', {
        signalData,
        fromUserId,
        fromSocketId: socket.id,
        name
      });
    });

    socket.on('webrtc_answer_meeting', ({ targetSocketId, signalData, fromUserId }) => {
      socket.to(targetSocketId).emit('webrtc_answer_meeting', {
        signalData,
        fromUserId,
        fromSocketId: socket.id
      });
    });

    socket.on('webrtc_ice_candidate_meeting', ({ targetSocketId, candidate, fromUserId }) => {
      socket.to(targetSocketId).emit('webrtc_ice_candidate_meeting', {
        candidate,
        fromUserId,
        fromSocketId: socket.id
      });
    });

    // Handle generic meeting actions: raise hand, chat, emoji, mute state
    socket.on('meeting_action', ({ meetingId, action, value }) => {
      const roomName = `meeting_${meetingId}`;
      // action could be: 'raise_hand', 'lower_hand', 'reaction_emoji', 'toggle_audio', 'toggle_video', 'screen_share'
      socket.to(roomName).emit('meeting_action_received', {
        userId: socket.user.id,
        socketId: socket.id,
        action,
        value,
        name: socket.userName
      });
    });

    socket.on('leave_meeting_room', ({ meetingId }) => {
      const roomName = `meeting_${meetingId}`;
      socket.leave(roomName);
      socket.to(roomName).emit('user_left_meeting', { userId: socket.user.id, socketId: socket.id });
      if (socket.currentMeetingRoom === roomName) {
         socket.currentMeetingRoom = null;
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket] User disconnected: ${socket.user.id}`);
      if (socket.currentMeetingRoom) {
        socket.to(socket.currentMeetingRoom).emit('user_left_meeting', { 
          userId: socket.user.id,
          socketId: socket.id
        });
      }
    });
  });

  return io;
}

module.exports = initSocket;
