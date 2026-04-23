const mysql = require('mysql2/promise');
require('dotenv').config();

async function resetDb() {
  try {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    });
    console.log(`Dropping and recreating database: ${process.env.DB_NAME}`);
    await conn.query(`DROP DATABASE IF EXISTS \`${process.env.DB_NAME}\``);
    await conn.query(`CREATE DATABASE \`${process.env.DB_NAME}\``);
    console.log('✅ Database reset complete.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Failed to reset DB:', err.message);
    process.exit(1);
  }
}

resetDb();
