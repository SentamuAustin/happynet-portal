// Generates a quick self-signed certificate for local/dev HTTPS using mkcert (if available)
// For production, use a real cert via reverse proxy.
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
const dir = './scripts/devcert';
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
try {
  execSync('which mkcert');
  execSync('mkcert -install', { stdio: 'inherit' });
  execSync('mkcert -key-file scripts/devcert/key.pem -cert-file scripts/devcert/cert.pem localhost 127.0.0.1 ::1', { stdio: 'inherit' });
  console.log('Self-signed cert created in scripts/devcert');
} catch (e) {
  console.log('mkcert not found. Provide your own certs or run behind a TLS proxy.');
}