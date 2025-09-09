import crypto from 'crypto';
import fetch from 'node-fetch';
import { db } from './db.js';

export const plans = [
  // ids are stable; amounts in UGX; data caps/time noted in description
  { id: 'p1000', amount: 1000, name: 'UGX 1,000 — 16hrs / 6GB', seconds: 16*60*60, dataCapGB: 6 },
  { id: 'p500', amount: 500, name: 'UGX 500 — 1hr / 1GB', seconds: 1*60*60, dataCapGB: 1 },
  { id: 'p6000', amount: 6000, name: 'UGX 6,000 — 7 days / 8GB daily', seconds: 7*24*60*60, dailyCapGB: 8 },
  { id: 'p20000', amount: 20000, name: 'UGX 20,000 — 30 days (fair use)', seconds: 30*24*60*60 },
  { id: 'p50000', amount: 50000, name: 'Family Bouquet — 50,000', seconds: 30*24*60*60, concurrent: 5 }
];

export function formatUGX(x){ return 'UGX ' + x.toLocaleString('en-UG'); }

function makeTxRef(){ return 'HN-' + Date.now() + '-' + Math.floor(Math.random()*1e6); }

export async function startPayment({ planId, phone, customerName, context }){
  const plan = plans.find(p => p.id === planId);
  if (!plan) throw new Error('Unknown plan');
  if (!phone) throw new Error('Phone required');

  // Save pre-transaction with Omada context (forwarded via query when Omada hits /portal)
  const q = context.query || {};
  const grantUrl = q.granturl || q.grantUrl || q.success || '';
  const token = q.token || q.authcode || q.authCode || '';
  const clientMac = (q.clientMac || q.client_mac || q.clientMacAddr || '').toLowerCase();
  const apMac = (q.apMac || q.ap_mac || '').toLowerCase();
  const ssid = q.ssid || '';
  const txRef = makeTxRef();
  db.prepare('INSERT INTO transactions (txRef, planId, amount, phone, customerName, status, token, clientMac, apMac, ssid, grantUrl) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(txRef, plan.id, plan.amount, phone, customerName||'', 'initiated', token, clientMac, apMac, ssid, grantUrl);

  // Create Flutterwave charge for Uganda Mobile Money (server-side)
  const payload = {
    tx_ref: txRef,
    amount: plan.amount,
    currency: 'UGX',
    email: `${txRef}@happynet.local`,
    name: customerName || 'HappyNet Customer',
    phone_number: phone,
    redirect_url: null, // using webhook
    // For mobile money Uganda
    type: 'mobile_money_uganda',
    // Allow card checkout as fallback:
    // Uncomment below to use hosted checkout instead of direct MoMo
    // "meta": { "checkout": "standard" }
  };

  const secret = process.env.FLW_SECRET_KEY;
  if (!secret) {
    // In dev without keys, just simulate a pay link (you'll still need to pay manually)
    const fake = { checkout_url: '/public/fakepay.html?tx_ref='+txRef, txRef };
    return { ok: true, provider: 'flutterwave', ...fake };
  }

  // Charge endpoint
  const url = 'https://api.flutterwave.com/v3/charges?type=mobile_money_uganda';
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${secret}`
    },
    body: JSON.stringify({
      tx_ref: txRef,
      amount: plan.amount,
      currency: 'UGX',
      email: payload.email,
      fullname: payload.name,
      phone_number: phone
    })
  });
  const data = await resp.json();
  // Depending on response, Flutterwave may return a link or meta to continue on USSD/Push
  db.prepare('UPDATE transactions SET gatewayPayload = ? WHERE txRef = ?')
    .run(JSON.stringify(data), txRef);

  return { ok: true, provider: 'flutterwave', response: data, txRef };
}

export async function verifyWebhook(req){
  const sig = req.headers['verif-hash'] || req.headers['verif-hash'.toLowerCase()];
  const expected = process.env.FLW_WEBHOOK_HASH;
  if (!expected || sig !== expected) throw new Error('Invalid webhook signature');
  return true;
}