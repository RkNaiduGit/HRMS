const mysql = require('mysql2/promise');
const path  = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = mysql.createPool({
  host:              process.env.DB_HOST     || 'localhost',
  user:              process.env.DB_USER     || 'root',
  password:          process.env.DB_PASSWORD || '',
  database:          process.env.DB_NAME     || 'hrms_db',
  charset:           'utf8mb4',           // full Unicode incl. emoji
  timezone:          '+00:00',            // always store UTC
  waitForConnections: true,
  connectionLimit:   10,
  queueLimit:        0,
  connectTimeout:    10_000,              // 10s connect timeout
  // Automatically reconnect idle connections
  enableKeepAlive:   true,
  keepAliveInitialDelay: 30_000,         // 30s keepalive ping
  multipleStatements: true,              // Needed to run audit.sql
});

// Force MySQL session properties so CURRENT_TIMESTAMP generates UTC instead of system date
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00';");
});
// Verify connectivity on startup
pool.getConnection()
  .then(conn => { conn.release(); console.log('✅ MySQL connected.'); })
  .catch(err => console.error('❌ MySQL connection failed:', err.message));

module.exports = pool;
