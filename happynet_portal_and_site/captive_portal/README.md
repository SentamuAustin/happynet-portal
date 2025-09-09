# Happy Net Captive Portal (Omada External Portal + Payments)

This is a production-ready **starter** for a TP-Link **Omada External Portal Server (EPS)** that sells internet access plans and unlocks clients after payment. It includes:

- Node.js + Express server
- SQLite database (via better-sqlite3)
- Responsive captive portal UI (HTML/CSS/JS)
- Plan catalog (editable)
- Flutterwave Mobile Money/Card checkout stubs (server-side) + webhook verification
- Omada EPS endpoints to authorize clients after payment
- Simple admin dashboard to view sales/sessions

> ⚠️ You must host this over **HTTPS** with a valid certificate (required by Omada for external portal pages).

## Quick start

1. **Install** (Node 18+ recommended):

```bash
npm install
```

2. **Copy env**:

```bash
cp .env.example .env
# then edit .env values
```

3. **Run** (dev, self-signed HTTPS):

```bash
npm run dev
```

4. **Point Omada to your portal**:

- Controller → Settings → Authentication → Portal → **External Portal Server**
- External Web Portal URL: `https://YOUR_DOMAIN/portal`
- (Optional) External RADIUS: *not required for this template*
- Keep Controller **running** to enforce portal authentication.

5. **Test payment flow** (Flutterwave test keys): open `https://YOUR_DOMAIN/portal?...` from a client behind your hotspot, choose a plan, enter phone, complete payment → you should be granted internet.

## Notes

- This starter uses **Flutterwave** by default (works in Uganda for cards + mobile money). You can switch to **Pesapal** by editing `scripts/payments.js`.
- Database file is `data/app.db`. Use the admin at `/admin` (password from `.env`) to see transactions.

Refer to `docs/` links in the code comments for Omada EPS and Flutterwave docs.