import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export let db;

export async function initDb(){
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);
  const dbPath = path.join(dataDir, 'app.db');
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  // tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      txRef TEXT UNIQUE,
      planId TEXT,
      amount INTEGER,
      phone TEXT,
      customerName TEXT,
      status TEXT,
      gatewayStatus TEXT,
      gatewayPayload TEXT,
      token TEXT,
      clientMac TEXT,
      apMac TEXT,
      ssid TEXT,
      grantUrl TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      clientMac TEXT,
      apMac TEXT,
      ssid TEXT,
      planId TEXT,
      startTs INTEGER,
      endTs INTEGER
    );
  `);
}