import fs from 'fs';
import https from 'https';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import cors from 'cors';
import bodyParser from 'body-parser';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { URL } from 'url';
import { db, initDb } from './scripts/db.js';
import { startPayment, verifyWebhook, plans, formatUGX } from './scripts/payments.js';
import { omadaAuthorize, makeGrantUrl } from './scripts/omada.js';

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

await initDb();

const app = express();
app.use(helmet());
app.use(morgan('dev'));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(cors({ origin: (process.env.ALLOWED_ORIGINS || '*').split(',') }));
app.use('/public', express.static(path.join(__dirname, 'public')));

// Health
app.get('/health', (req,res)=>res.json({ ok: true }));

// Landing page for External Portal
app.get('/portal', (req, res) => {
  // Omada passes many query params, we keep them attached in the page for the JS to reuse.
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

// Plans catalog
app.get('/api/plans', (req,res) => {
  res.json(plans);
});

// Start payment
app.post('/api/pay', async (req, res) => {
  try {
    const { planId, phone, customerName } = req.body;
    const context = { query: req.query, ip: req.ip, ua: req.headers['user-agent'] };
    const init = await startPayment({ planId, phone, customerName, context });
    res.json(init);
  } catch (e) {
    console.error(e);
    res.status(400).json({ error: e.message || 'Payment init failed' });
  }
});

// Flutterwave webhook
app.post('/webhook/flutterwave', express.raw({ type: '*/*' }), async (req, res) => {
  try {
    await verifyWebhook(req);
    // If verified, create session and call Omada authorize
    const payload = JSON.parse(req.body.toString());
    const txRef = payload?.data?.tx_ref || payload?.data?.txRef;
    const row = db.prepare('SELECT * FROM transactions WHERE txRef = ?').get(txRef);
    if (!row) throw new Error('Unknown transaction');
    // Mark paid
    db.prepare('UPDATE transactions SET status = ?, gatewayStatus = ? WHERE txRef = ?')
      .run('paid', payload?.data?.status || 'successful', txRef);

    // Create/extend session
    const plan = plans.find(p => p.id === row.planId);
    const now = Math.floor(Date.now()/1000);
    const expiry = now + plan.seconds;
    db.prepare('INSERT INTO sessions (clientMac, apMac, ssid, planId, startTs, endTs) VALUES (?,?,?,?,?,?)')
      .run(row.clientMac, row.apMac, row.ssid, row.planId, now, expiry);

    // Authorize on Omada
    const grantUrl = makeGrantUrl(row.grantUrl, row.clientMac);
    await omadaAuthorize({ token: row.token, plan, clientMac: row.clientMac });
    console.log('Authorized, redirecting to:', grantUrl);
    return res.status(200).send('ok');
  } catch (e) {
    console.error('Webhook error:', e.message);
    return res.status(200).send('ok'); // Always 200 to avoid retries storm
  }
});

// Simple admin (very basic)
app.get('/admin', (req,res)=>{
  const pwd = req.query.p || '';
  if (pwd !== process.env.ADMIN_PASSWORD) return res.status(401).send('Unauthorized');
  const txs = db.prepare('SELECT * FROM transactions ORDER BY createdAt DESC').all();
  const sess = db.prepare('SELECT * FROM sessions ORDER BY startTs DESC').all();
  res.setHeader('Content-Type','text/html');
  res.end(`
    <html><head><title>HappyNet Admin</title><meta name="viewport" content="width=device-width, initial-scale=1"/></head>
    <body style="font-family: system-ui, sans-serif; padding:16px">
      <h2>Transactions</h2>
      <pre>${JSON.stringify(txs, null, 2)}</pre>
      <h2>Active/Recent Sessions</h2>
      <pre>${JSON.stringify(sess, null, 2)}</pre>
    </body></html>
  `);
});

// HTTPS server (dev self-signed if provided)
const port = process.env.PORT || 443;
let server;
if (process.env.DEV_SSL_KEY && process.env.DEV_SSL_CERT && fs.existsSync(process.env.DEV_SSL_KEY)) {
  const options = {
    key: fs.readFileSync(process.env.DEV_SSL_KEY),
    cert: fs.readFileSync(process.env.DEV_SSL_CERT),
  };
  server = https.createServer(options, app).listen(port, ()=>{
    console.log('HTTPS portal listening on', port);
  });
} else {
  // Fallback to HTTP (reverse proxy TLS recommended)
  server = app.listen(process.env.HTTP_PORT || 3000, ()=>{
    console.log('HTTP portal listening on', process.env.HTTP_PORT || 3000);
  });
}