# Deploying Boundless to the Lightsail VM (PM2, self-hosted Postgres, local uploads)

Everything runs on one Ubuntu VM: native Postgres, local disk uploads, PM2
supervising the backend + frontend Node processes, Nginx as the only
public-facing thing. No Docker, no managed AWS services — the VM is
treated the same way as a local dev machine.

The Next.js frontend (`frontend/`) was briefly deployed on Vercel — moved
back to this VM due to Vercel plan limits. If a Vercel project/domain is
still configured from that attempt, remove `boundlessadventure.com`/`www`
from it (or just stop using it) once this VM is serving them instead, so
the two don't fight over DNS.

Run the numbered steps once, by hand, to bring the VM up. After that,
`./deploy.sh` handles every future update.

## 0. Baseline packages

```bash
sudo apt update && sudo apt upgrade -y
sudo adduser deploy && sudo usermod -aG sudo deploy   # don't deploy as root/ubuntu
sudo apt install -y nginx postgresql postgresql-contrib certbot python3-certbot-nginx git

# Node 20 LTS (via NodeSource) + PM2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2

sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```
Then in the Lightsail console's networking tab, restrict SSH (22) to your IP.

## 1. Postgres (native, local-only)

```bash
sudo -u postgres createuser --pwprompt erp_user
sudo -u postgres createdb -O erp_user boundless
```
Postgres binds to `localhost` only by default — leave it that way, never
expose 5432 externally. Confirm with `sudo ss -tlnp | grep 5432`.

For `deploy/backup.sh` to run `pg_dump` without a password prompt, add a
`~/.pgpass` for the `deploy` user:
```bash
echo "localhost:5432:boundless:erp_user:<the real password>" > ~/.pgpass
chmod 600 ~/.pgpass
```

## 2. Clone the repo + real env files

```bash
sudo mkdir -p /opt/boundless && sudo chown deploy:deploy /opt/boundless
git clone <your-repo-url> /opt/boundless
cd /opt/boundless
```
Create these directly on the VM (copy from each app's `.env.example`,
fill in real production values). **Never commit any of these.**

- `backend/.env` — PACO live keys, SMTP creds, JWT secrets, `DATABASE_URL`
  pointing at the `erp_user`/`boundless` DB above, and `ALLOWED_ORIGINS`
  set to `https://boundlessadventure.com,https://www.boundlessadventure.com,https://admin.boundlessadventure.com`
  (comma-separated, no spaces — see `backend/src/config/cors.ts`; without
  this, the browser gets CORS errors calling the API). For the partner portal also set
  `PUBLIC_SITE_URL` and `B2B_PORTAL_URL` to `https://boundlessadventure.com` (used in the password
  links emailed to agencies), `ADMIN_PANEL_URL` to
  `https://admin.boundlessadventure.com` (used in the "Review booking" link emailed to staff) and `B2B_PAYMENT_INSTRUCTIONS` (bank details shown on the payment form).
- `frontend/.env.production` — `NEXT_PUBLIC_SITE_URL=https://boundlessadventure.com`,
  `NEXT_PUBLIC_API_URL=https://api.boundlessadventure.com/api`,
  `API_URL=https://api.boundlessadventure.com/api`,
  `ADMIN_URL=https://admin.boundlessadventure.com` (old staff links under `/b2b/ops`
  redirect there; read at build time, so rebuild after changing it),
  `NEXT_PUBLIC_APP_ENV=production`, real Turnstile site key, and
  `REVALIDATION_SECRET` matching the backend's. Set `NEXT_PUBLIC_COMPANY_NAME`, `_EMAIL`, `_PHONE`,
  `_ADDRESS` and `_EMERGENCY` too: they are printed on agency invoices, receipts and vouchers
  (read at build time; without them documents show `info@example.com`).
- `PORTAL_PROXY_SECRET` in both `backend/.env` and `frontend/.env.production` — the same random value
  (`openssl rand -hex 32`). It lets the API trust the partner's IP address passed on by the portal. Without it the
  audit log shows the frontend server's address and the per-address sign-in limit is off.
- `frontend-admin/.env.production` — just `VITE_API_URL=https://api.boundlessadventure.com/api`.
  (Its `.env.example` also lists `VITE_SUPABASE_*` vars — checked, they're
  dead: the only component using Supabase isn't imported anywhere in the
  app. The real upload path is `MediaUrlField`, which goes through the
  backend. Skip Supabase entirely.)

## 3. First build + schema

```bash
cd backend && npm ci && npx prisma migrate deploy && npm run build && cd ..
cd frontend && npm ci && npm run build && cd ..
cd frontend-admin && npm ci && npm run build && cd ..
```

## 4. Start under PM2

```bash
pm2 start deploy/ecosystem.config.js
pm2 save
pm2 startup   # run the printed systemd command so PM2 survives reboots
```

## 5. Nginx + TLS

```bash
sudo cp deploy/nginx/boundless.conf /etc/nginx/sites-available/boundless
sudo ln -s /etc/nginx/sites-available/boundless /etc/nginx/sites-enabled/
sudo htpasswd -c /etc/nginx/.htpasswd-admin <admin-username>   # admin panel lock
sudo nginx -t && sudo systemctl reload nginx

sudo certbot --nginx \
  -d boundlessadventure.com -d www.boundlessadventure.com \
  -d api.boundlessadventure.com -d admin.boundlessadventure.com
```
(Swap in the real domain first if it isn't `boundlessadventure.com` —
edit `deploy/nginx/boundless.conf` before copying it. All four DNS
records need to already point at this VM's IP in Cloudflare, DNS-only/
grey-cloud, before certbot can issue for them — request certs one
subdomain at a time as each record goes live if they're not all ready yet.)

## 6. Backups

```bash
sudo mkdir -p /opt/backups && sudo chown deploy:deploy /opt/backups
chmod +x deploy/backup.sh
crontab -e
# add:
0 2 * * * /opt/boundless/deploy/backup.sh >> /var/log/boundless-backup.log 2>&1
```
Run it once by hand first (`./deploy/backup.sh`) to confirm it actually
works before trusting the cron.

## Ongoing deploys

```bash
cd /opt/boundless
./deploy/deploy.sh          # everything
./deploy/deploy.sh backend  # just one app
```

## WhatsApp staff alerts (optional)

The numbers in `WHATSAPP_ADMIN_RECIPIENTS` get a WhatsApp message when an agency submits or resubmits a booking or custom
request, and when it submits a payment receipt. Messages are queued in the same database transaction as the submission
(`whatsapp_messages` table), sent every 15 seconds, and retried for about 7 hours. A WhatsApp outage never blocks one.

1. **Sender.** In the Meta app, add a real business phone number under WhatsApp and copy its *Phone number ID*. The free
   test number only reaches numbers you have added to its recipient list.
2. **Token.** Business settings > System users: create one, assign it the app and the WhatsApp account, and generate a
   token with `business_management`, `whatsapp_business_management` and `whatsapp_business_messaging`. Choose the
   longest expiry offered, and note the date if there is one. The API testing page's token is temporary.
3. **Templates.** In WhatsApp Manager > Message templates, create the two below: category **Utility**, language
   **English (US)**. Copy them exactly; the order of the variables matters, and `*stars*` make the labels bold. The last
   line stays in the body: Meta refuses a body that ends with a variable, and the line is too long for a footer.
   The button is *Visit website* with a *dynamic* URL and is required. Wait until both are approved.

   **`b2b_booking_approval`**, header (text) `Booking needs your approval`:

   ```
   *Booking:* {{1}}
   *Agency:* {{2}}
   *Trip:* {{3}}
   *Departs:* {{4}}
   *Travellers:* {{5}}
   *Net price:* {{6}}

   Opens this record in the CMS, where you can approve or reject it.
   ```

   Button `Review booking`: `https://admin.boundlessadventure.com/b2b/bookings/{{1}}`.
   Samples: BA-1454, Himal Travels, Kailash Mansarovar Yatra 2027, 17 May 2027, 1, USD 2,000.00.

   **`b2b_payment_approval`**, header (text) `Payment needs your approval`:

   ```
   *Agency:* {{1}}
   *Pays for:* Booking {{2}}
   *Amount sent:* {{3}}
   *Method:* {{4}}
   *Booking total:* {{5}}

   Opens this record in the CMS, where you can approve or reject it.
   ```

   Button `Review payment`: `https://admin.boundlessadventure.com/b2b/payment-proofs?receipt={{1}}`.
   Samples: Himal Travels, BA-1446, USD 1,400.00, Khalti, USD 2,800.00.

   The name and picture at the top of the chat are the phone number's display name and profile, set in WhatsApp Manager.
4. **Settings.** Fill in the `WHATSAPP_*` values in `backend/.env` (see `.env.example`), set `WHATSAPP_ENABLED=true`, run
   `npx prisma migrate deploy` and restart the backend.
5. **Delivery updates.** In the app's WhatsApp > Configuration, set the callback URL to
   `https://api.boundlessadventure.com/api/webhooks/whatsapp`, the verify token to `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and
   subscribe to the `messages` field. Without this, messages still go out but stay at `SENT`.

To see what happened to an alert:
`SELECT "createdAt", recipient, status, "attemptCount", "lastError" FROM whatsapp_messages ORDER BY "createdAt" DESC LIMIT 20;`

## Go-live checklist

- [ ] `ufw status` / Lightsail firewall: only 22 (your IP), 80, 443 open
- [ ] Postgres unreachable from outside the VM
- [ ] Real `.env` values in place on all three apps, nothing left as a dev/test placeholder
- [ ] `certbot renew --dry-run` succeeds
- [ ] `./deploy/backup.sh` run manually once, files actually appear in `/opt/backups`
- [ ] `pm2 startup` + a real `sudo reboot` test — both PM2 apps come back on their own
- [ ] Domain removed/unused in the Vercel project, so it can't reclaim the DNS
