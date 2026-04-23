require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
const http = require('http');
const pool = require('./db/connection');

const initSocket = require('./socket');
const requestId = require('./middleware/requestId');
const authRoutes = require('./routes/auth');
const departmentRoutes = require('./routes/departments');
const employeeRoutes = require('./routes/employees');
const attendanceRoutes = require('./routes/attendance');
const leaveRoutes = require('./routes/leaves');
const salaryRoutes = require('./routes/salary');
const dashboardRoutes = require('./routes/dashboard');
const userRoutes = require('./routes/users');
const messageRoutes = require('./routes/messages');
const groupRoutes = require('./routes/groups');
const calendarRoutes = require('./routes/calendar');


const app = express();
const PORT = process.env.PORT || 5000;

// ─── Trust Proxy (required on Hostinger / any Nginx reverse proxy) ────────────
// '1' = trust the first hop (Hostinger's Nginx). Without this, express-rate-limit
// throws a ValidationError when X-Forwarded-For header is present.
app.set('trust proxy', 1);


// ─── Security Headers ─────────────────────────────────────────────────────────
app.use(helmet());

// ─── CORS ─────────────────────────────────────────────────────────────────────
const defaultOrigin = process.env.NODE_ENV === 'production'
  ? 'https://hrms-test.cabptoid.com'
  : 'http://localhost:5173';
const allowedOrigins = (process.env.CORS_ORIGIN || defaultOrigin).split(',').map(s => s.trim());
app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (e.g. curl, Postman, same-origin)
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS policy: Origin '${origin}' not allowed.`));
  },
  credentials: true,
}));

// ─── Request ID (traceability) ────────────────────────────────────────────────
app.use(requestId);

// ─── Structured Request Logger ────────────────────────────────────────────────
const morganFormat = process.env.NODE_ENV === 'production'
  ? ':req[x-request-id] :method :url :status :response-time ms'
  : 'dev';
app.use(morgan(morganFormat));

// ─── Body Parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ─── Global Rate Limiter ─────────────────────────────────────────────────────
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 minutes
  max: 500,                    // 500 requests per window for general API
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please slow down.' },
}));

// ─── Brute-Force Protection on Login ─────────────────────────────────────────
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again in 15 minutes.' },
});

// ─── Health Check ─────────────────────────────────────────────────────────────
const startTime = Date.now();
app.get('/api/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT 1');
    dbStatus = 'connected';
  } catch { /* noop */ }

  res.json({
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    db: dbStatus,
    uptime: Math.floor((Date.now() - startTime) / 1000) + 's',
    version: process.env.npm_package_version || '1.0.0',
    env: process.env.NODE_ENV || 'development',
    ts: new Date().toISOString(),
  });
});

// ─── Setup Endpoint (Hostinger Auto-Seed) ────────────────────────────────────
app.get('/api/setup', async (req, res) => {
  try {
    // Check if users exist to prevent re-seeding
    const [rows] = await pool.query("SHOW TABLES LIKE 'users'");
    if (rows.length > 0) {
      const [users] = await pool.query("SELECT COUNT(*) as count FROM users");
      if (users[0].count > 0) {
        return res.status(400).json({ message: "Database is already setup & seeded." });
      }
    }

    const runSchema = require('../setup_db');
    const runSeed = require('../seed_data');

    await runSchema();
    await runSeed();

    res.json({ message: "✅ Database tables created and mock data seeded successfully!" });
  } catch (err) {
    console.error('Setup Endpoint Error:', err);
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Force Re-Seed Endpoint (Fixes AES key mismatch) ────────────────────────
app.get('/api/reseed', async (req, res) => {
  try {
    // Wipe all encrypted / mock data — schema & admin users stay
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE salary');
    await pool.query('TRUNCATE TABLE leaves');
    await pool.query('TRUNCATE TABLE attendance');
    await pool.query('DELETE FROM users WHERE employee_id IS NOT NULL');
    await pool.query('TRUNCATE TABLE employees');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');

    // Re-seed with the current AES key
    // Clear require cache so the module re-reads env
    delete require.cache[require.resolve('../seed_data')];
    const runSeed = require('../seed_data');
    await runSeed();

    res.json({ message: "✅ Data re-seeded successfully with the current AES key!" });
  } catch (err) {
    console.error('Reseed Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Diagnostics Endpoint (To catch Hostinger hidden errors) ─────────────────
app.get('/api/debug', async (req, res) => {
  try {
    const db = {};
    const tables = ['users', 'roles', 'departments', 'employees', 'attendance', 'leaves', 'salary'];
    for (const t of tables) {
      try {
        const [[{ c }]] = await pool.query(`SELECT COUNT(*) as c FROM ${t}`);
        db[t] = c;
      } catch (e) {
        db[t] = `ERROR: ${e.message}`;
      }
    }

    // Test decryption on the first employee to see if AES key is correct
    let cryptoTest = 'No employees to test';
    try {
      const [[emp]] = await pool.query('SELECT email FROM employees LIMIT 1');
      if (emp && emp.email) {
        const { decrypt } = require('./utils/encrypt');
        cryptoTest = `Decrypted email: ${decrypt(emp.email)}`;
      }
    } catch (e) {
      cryptoTest = `DECRYPTION FAILED: ${e.message}`;
    }

    res.json({
      env: {
        node_env: process.env.NODE_ENV,
        cors_origin: process.env.CORS_ORIGIN,
        aes_key_length: (process.env.AES_SECRET_KEY || '').length,
      },
      db_counts: db,
      crypto_test: cryptoTest
    });
  } catch (err) {
    res.status(500).json({ core_error: err.message });
  }
});

// ─── Migration Endpoint ────────────────────────────────────────────────────────
app.get('/api/migrate-attendance', async (req, res) => {
  const queries = [
    'ALTER TABLE employees ADD COLUMN face_descriptor TEXT DEFAULT NULL',
    'ALTER TABLE attendance ADD COLUMN location VARCHAR(255) DEFAULT NULL',
    'ALTER TABLE attendance ADD COLUMN ip_address VARCHAR(45) DEFAULT NULL',
    'ALTER TABLE attendance ADD COLUMN image_path VARCHAR(255) DEFAULT NULL'
  ];
  let results = [];

  for (const q of queries) {
    try {
      await pool.query(q);
      results.push(`✅ SUCCESS: ${q}`);
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        results.push(`⚠️ SKIPPED (Already exists): ${q}`);
      } else {
        results.push(`❌ ERROR: ${e.message} | Query: ${q}`);
      }
    }
  }

  res.json({ results });
});

// ─── Static Files (Uploads) ──────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads')));

// ─── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/auth', loginLimiter, authRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/salary', salaryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/users', userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/calendar', calendarRoutes);


// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found.` });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  const requestId = req.requestId || 'N/A';
  console.error(`[ERROR] [${requestId}]`, err.message, err.stack);

  // CORS errors
  if (err.message?.startsWith('CORS policy')) {
    return res.status(403).json({ message: err.message });
  }

  res.status(err.status || 500).json({
    message: err.message || 'Internal server error.',
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
    requestId,
  });
});

// ─── Start Server (only when run directly, not in tests) ──────────────────────
const isTest = process.env.NODE_ENV === 'test' || typeof jest !== 'undefined';

if (!isTest) {
  // Auto-apply audit_logs table
  (async () => {
    try {
      const auditSql = fs.readFileSync(path.join(__dirname, 'db', 'audit.sql'), 'utf8');
      await pool.query(auditSql);
      console.log('✅ audit_logs table verified.');
    } catch (e) {
      console.warn('⚠️  Could not verify audit_logs table:', e.message);
    }

    try {
      const chatSql = fs.readFileSync(path.join(__dirname, 'db', 'chat.sql'), 'utf8');
      await pool.query(chatSql);
      console.log('✅ chat tables verified.');
    } catch (e) {
      console.warn('⚠️  Could not verify chat tables:', e.message);
    }

    try {
      const calSql = fs.readFileSync(path.join(__dirname, 'db', 'calendar.sql'), 'utf8');
      // Run each statement separately
      for (const stmt of calSql.split(';').map(s => s.trim()).filter(Boolean)) {
        await pool.query(stmt);
      }
      console.log('✅ calendar tables verified.');
    } catch (e) {
      console.warn('⚠️  Could not verify calendar tables:', e.message);
    }
  })();

  const server = http.createServer(app);
  const io = initSocket(server, allowedOrigins);
  app.set('io', io); // make io accessible in routes via req.app.get('io')

  server.listen(PORT, () => {
    console.log(`✅ HRMS API running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
  });

  server.on('error', (err) => {
    console.error('❌ Server failed to start on port', PORT, '-', err.message);
    process.exit(1);
  });

  function shutdown(signal) {
    console.log(`\n📴 ${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      try { await pool.end(); console.log('✅ DB pool closed. Goodbye.'); }
      catch (e) { console.error('Error closing DB pool:', e.message); }
      process.exit(0);
    });
    setTimeout(() => { console.error('⚠️  Forced shutdown after timeout.'); process.exit(1); }, 10_000);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app; // for testing

