// Set NODE_ENV to test before any module is loaded
// This prevents the HTTP server from starting during tests
process.env.NODE_ENV = 'test';
