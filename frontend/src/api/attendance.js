import api from './axiosInstance';
export const getAttendance = (page = 1, limit = 50) => api.get('/attendance', { params: { page, limit } });
export const getAttendanceByEmployee = (empId) => api.get(`/attendance/employee/${empId}`);
export const createAttendance = (data) => api.post('/attendance', data);
export const updateAttendance = (id, data) => api.put(`/attendance/${id}`, data);
export const deleteAttendance = (id) => api.delete(`/attendance/${id}`);
