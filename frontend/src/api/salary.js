import api from './axiosInstance';
export const getSalary = (page = 1, limit = 20) => api.get('/salary', { params: { page, limit } });
export const getSalaryByEmployee = (empId) => api.get(`/salary/employee/${empId}`);
export const createSalary = (data) => api.post('/salary', data);
export const updateSalary = (id, data) => api.put(`/salary/${id}`, data);
export const deleteSalary = (id) => api.delete(`/salary/${id}`);
