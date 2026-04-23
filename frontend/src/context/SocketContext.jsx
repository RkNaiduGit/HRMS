import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const [socket, setSocket]           = useState(null);
  const [unreadCounts, setUnreadCounts] = useState(0);
  const [calendarBadge, setCalendarBadge] = useState(0); // new meeting / task badge

  useEffect(() => {
    if (!token || !user) {
      if (socket) { socket.disconnect(); setSocket(null); }
      return;
    }

    const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5000';

    const newSocket = io(backendUrl, {
      auth: { token },
      withCredentials: true,
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    newSocket.on('connect', () => console.log('Socket connected'));

    // ── Chat ─────────────────────────────────────────────────────────────
    newSocket.on('receive_message',       () => setUnreadCounts(prev => prev + 1));
    newSocket.on('receive_group_message', () => setUnreadCounts(prev => prev + 1));

    // ── Calendar: Meeting invite ──────────────────────────────────────────
    newSocket.on('meeting_invite', (data) => {
      toast.success(data.message || `📅 New meeting invite: ${data.title}`, {
        duration: 7000,
        icon: '📅',
      });
      setCalendarBadge(prev => prev + 1);
    });

    // ── Calendar: Task assignment ─────────────────────────────────────────
    newSocket.on('task_assigned', (data) => {
      toast.success(data.message || `📋 New task: ${data.title}`, {
        duration: 7000,
        icon: '📋',
      });
      setCalendarBadge(prev => prev + 1);
    });

    setSocket(newSocket);
    return () => newSocket.disconnect();
  }, [token, user]);

  const clearUnread         = ()  => setUnreadCounts(0);
  const clearCalendarBadge  = ()  => setCalendarBadge(0);

  return (
    <SocketContext.Provider value={{ socket, unreadCounts, clearUnread, calendarBadge, clearCalendarBadge }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
