import api from './axiosInstance';
export const getEmployees = (page = 1, limit = 50) => api.get('/employees', { params: { page, limit } });
export const getEmployee = (id) => api.get(`/employees/${id}`);
export const getEmployeeProfile = (id) => api.get(`/employees/${id}/profile`);
export const createEmployee = (data) => api.post('/employees', data);
export const updateEmployee = (id, data) => api.put(`/employees/${id}`, data);
export const deleteEmployee = (id) => api.delete(`/employees/${id}`);
