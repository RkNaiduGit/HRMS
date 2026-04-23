// Minimal test app — no dependencies, no routes, no DB
// Used to verify Hostinger Phusion Passenger can run Node.js at all
const http = require('http');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    status: 'ok',
    message: 'Hostinger Node.js is working!',
    port: process.env.PORT || 'not set',
    node: process.version,
    ts: new Date().toISOString()
  }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('✅ Test server running on port ' + PORT);
});

module.exports = server;
