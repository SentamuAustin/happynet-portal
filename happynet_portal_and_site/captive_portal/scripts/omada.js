import fetch from 'node-fetch';

/**
 * Minimal Omada authorize call.
 * Omada EPS expects your portal to POST token and allow the client. See docs:
 * https://www.tp-link.com/us/support/faq/3231/
 */
export async function omadaAuthorize({ token, plan, clientMac }){
  // In many EPS flows you POST the token back to the controller:
  // POST /api/v2/hotspot/extPortal/auth  with headers: Authorization: portalToken <token>
  // Some older versions use /hotspot/authorize with form params.
  // We implement the v5 style (token header). Adjust per your controller version.
  if (!token) return;
  const url = '/api/v2/hotspot/extPortal/auth';
  const base = process.env.OMADA_BASE_URL || '';
  const endpoint = base.replace(/\/+$/,'') + url;

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `portalToken ${token}`
      },
      body: JSON.stringify({})
    });
    const text = await resp.text();
    console.log('Omada auth status', resp.status, text.slice(0,200));
  } catch (e) {
    console.error('Omada authorize failed:', e.message);
  }
}

export function makeGrantUrl(grantUrl, clientMac){
  if (!grantUrl) return 'https://example.com';
  // Ensure the MAC is appended if placeholder exists
  try {
    const u = new URL(grantUrl);
    if (clientMac) u.searchParams.set('clientMac', clientMac);
    return u.toString();
  } catch {
    return grantUrl;
  }
}