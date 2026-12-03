require('dotenv').config();
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';
const isLocal = host === 'localhost' || host === '127.0.0.1';

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'wardrobe_maker',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  // TiDB Cloud requires TLS; local MariaDB usually doesn't have it set up
  ssl: isLocal ? undefined : { minVersion: 'TLSv1.2', rejectUnauthorized: true },
});

module.exports = pool;