import api from './axiosInstance';
export const getLeaves = (page = 1, limit = 50) => api.get('/leaves', { params: { page, limit } });
export const applyLeave = (data) => api.post('/leaves', data);
export const updateLeave = (id, data) => api.put(`/leaves/${id}`, data);
export const patchLeaveStatus = (id, status) => api.patch(`/leaves/${id}/status`, { status });
export const deleteLeave = (id) => api.delete(`/leaves/${id}`);
