import api from './axiosInstance';

/** Fetch all events (meetings + tasks) for a date range (ISO UTC strings) */
export const getCalendarEvents = (start, end) =>
  api.get('/calendar', { params: { start, end } });

/* ─── Meetings ─────────────────────────────────────────────────────────────── */
export const createInstantMeeting = (attendee_id) => api.post('/calendar/meetings/instant', { attendee_id });
export const createMeeting  = (data)     => api.post('/calendar/meetings', data);
export const updateMeeting  = (id, data) => api.put(`/calendar/meetings/${id}`, data);
export const deleteMeeting  = (id)       => api.delete(`/calendar/meetings/${id}`);

/* ─── Tasks ────────────────────────────────────────────────────────────────── */
export const createTask  = (data)     => api.post('/calendar/tasks', data);
export const updateTask  = (id, data) => api.put(`/calendar/tasks/${id}`, data);
export const deleteTask  = (id)       => api.delete(`/calendar/tasks/${id}`);
