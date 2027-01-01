# Deploy: the prototype on AWS (Mumbai)

A cheap, simple setup for showing eQueue to people, not yet for the public. Chosen 2026-12-30:
- **One EC2 server** runs the web app (Next.js) and the API (NestJS) behind Caddy (free automatic HTTPS), on one domain.
  The site then works exactly like local development: login cookie, live tracker stream and per-network limits need no
  code change. (Netlify was dropped: its proxy buffers or cuts the tracker's live stream.)
- **Upstash** for Redis (free tier), **Neon** for Postgres (free tier), **SQS + Lambda** for the worker, an
  **EventBridge schedule** for the reconcile job.
- **AWS and Redis in Mumbai** (`ap-south-1`), **Postgres in Singapore**. A new AWS account is a "project" locked to one
  region picked from your address (India gets Mumbai); unlocking others is irreversible and removes the free plan's spend
  limits, so we stay in Mumbai. Neon has no Mumbai region, so Neon stays in Singapore: each Postgres call adds ~60 ms
  each way, a few per page (~0.1-0.25 s), fine for a prototype; most writes happen in the background (Lambda). Redis,
  used on every join and tracker update, sits next to the API in Mumbai. If pages feel slow later, move Postgres to a
  Mumbai provider (e.g. Supabase): only `DATABASE_URL` changes.
- **Monitoring and alarms are parked** until a public launch (`docs/operations.md`). Step 3 still sets a cost alert.

You do every step in the providers' consoles and on the server; nothing here is run by Claude (rules: no production
migrations, no `.env` files). Replace `queue.example.com` with your own domain everywhere.

```
Browser ──HTTPS──► EC2 server (Caddy)
                    ├─ /api/*  ──► API (NestJS, :4000) ──► Upstash Redis (the live line)
                    │                                 ├──► Neon Postgres (the record)
                    │                                 └──► SQS queues (jobs)
                    └─ the rest ──► Web (Next.js, :3000) ── server calls ──► API (localhost:4000)

SQS ──► Lambda worker (4 functions) ──► Neon (+ Resend for "queue is open" emails)
EventBridge, every 5 min ──► Lambda reconcile ──► Upstash + Neon
```

## What it costs
| Part | Monthly | Notes |
|---|---|---|
| EC2 `t4g.small` (2 GB) | ~$15 | Covered by new-account credits ($100 on sign-up, up to $100 more) for the first months. Stop the server when you are not demoing: compute stops billing |
| Public IP (Elastic IP) + 20 GB disk | ~$5 | Charged even while the server is stopped |
| SQS, Lambda, EventBridge, Lambda logs | ~$0–1 | Mostly inside the always-free allowances |
| Neon, Upstash | $0 | Free tiers (Upstash: 500K commands a month) |
| **Total after credits** | **~$20** | Check the current prices in each console |

## Before you start
- An AWS account. A new account gets the free-tier credits; choose the **Free plan** if you never want a surprise bill
  (it stops services when credits run out), or the Paid plan with the budget alert from step 3.
- Your domain's DNS settings (the same domain you verified in Resend is fine: use a subdomain such as `queue.`).
- Your Resend API key and a sender on the verified domain, e.g. `eQueue <noreply@example.com>`.
- The GitHub repo (`ram1017/eQueue`) pushed with the code you want to deploy.

---

## Step 1: Neon (Postgres)
1. neon.com → **New project**. Postgres 17, region **AWS Asia Pacific (Singapore)**, the closest to Mumbai. The
   region can never change.
2. **Connect** → copy two connection strings (both include `?sslmode=require`):
   - **Pooled** (host contains `-pooler`): this is `DATABASE_URL` for the API and the worker.
   - **Direct** (turn "Connection pooling" off): this is `DATABASE_URL_DIRECT`, for migrations only.
3. Create the tables, from your laptop, in the repo:
   ```bash
   DATABASE_URL_DIRECT='postgresql://…direct…' pnpm db:migrate
   ```
   Then Neon → **Tables**: you should see `users`, `events`, `bookings`, `sessions`, `event_notify`.
4. Good to know: on the free plan the database sleeps after 5 idle minutes. The first request after that takes about a
   second longer.

## Step 2: Upstash (Redis)
1. console.upstash.com → **Create Database** → Redis. Region **AWS ap-south-1 (Mumbai)**, TLS on. If you already made
   one in another region, delete it and create it again (it is empty).
2. In the database's settings make sure **Eviction is OFF**. With eviction on, Redis may throw away queue keys when
   full; eQueue needs it to refuse instead.
3. Copy the `rediss://default:…@….upstash.io:6379` URL: this is `REDIS_URL`.
4. The free tier is 500K commands a month. A quiet prototype uses far less; the **Usage** tab shows it.

## Step 3: AWS account basics
1. Region: your account is locked to **Asia Pacific (Mumbai) ap-south-1**, so every AWS step below happens there
   (the console has no region selector until advanced features are turned on; leave them off).
2. **Manage billing → Budgets → Create budget** → monthly cost budget, $10, email alert at 80%. This is a cost guard, not app
   monitoring: it tells you before a forgotten resource eats the credits.
3. Turn on MFA for your sign-in. No IAM user is needed: the project's **Manage team** page handles sign-in, and the
   app itself uses two roles (step 5), never AWS keys.

## Step 4: SQS queues
Create the 4 dead-letter queues first, then the 4 job queues that point at them. All **Standard** queues.

| Queue | Settings |
|---|---|
| `persist-booking-dlq`, `booking-status-dlq`, `event-closed-dlq`, `notify-queue-open-dlq` | Message retention 14 days |
| `persist-booking`, `booking-status`, `event-closed`, `notify-queue-open` | Visibility timeout **180 s**, retention 4 days, **Dead-letter queue: enabled**, the matching `-dlq`, **Maximum receives 5** |

Copy the 4 job queue URLs, e.g. `https://sqs.ap-south-1.amazonaws.com/123456789012/persist-booking`.

## Step 5: Two IAM roles (in CloudShell)
A role is a permission badge a server or function wears, so no AWS keys go in any file:
- `equeue-server` (the EC2 server): may only send jobs to the 4 queues.
- `equeue-worker` (the Lambda functions): may write logs and read its queues.

In a project account, searching "IAM" in the console opens the Projects page, so create the roles from **CloudShell**
(button at the bottom left of the console: a terminal already signed in to your account). Paste:
```bash
ACCT=$(aws sts get-caller-identity --query Account --output text)
REGION=ap-south-1

# Role for the EC2 server: may only send jobs to the 4 queues
aws iam create-role --role-name equeue-server --assume-role-policy-document \
  '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam put-role-policy --role-name equeue-server --policy-name send-jobs --policy-document \
  "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"sqs:SendMessage\",\"Resource\":[\"arn:aws:sqs:$REGION:$ACCT:persist-booking\",\"arn:aws:sqs:$REGION:$ACCT:booking-status\",\"arn:aws:sqs:$REGION:$ACCT:event-closed\",\"arn:aws:sqs:$REGION:$ACCT:notify-queue-open\"]}]}"
aws iam create-instance-profile --instance-profile-name equeue-server
aws iam add-role-to-instance-profile --instance-profile-name equeue-server --role-name equeue-server

# Role for the Lambda worker: write logs, read its SQS queues
aws iam create-role --role-name equeue-worker --assume-role-policy-document \
  '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam attach-role-policy --role-name equeue-worker \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
aws iam attach-role-policy --role-name equeue-worker \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaSQSQueueExecutionRole

# Check: both names should be listed
aws iam list-roles --query "Roles[?starts_with(RoleName,'equeue')].RoleName"
```
The queue names must match step 4; the queues may be created before or after. If a command fails with
`AccessDenied`, stop and note the message: the free plan blocks that action, and the fallback is the Lambda console's
own "create a new role" option plus an access key for the server.

## Step 6: The EC2 server (web + API)
### 6a. Launch it
**EC2 → Launch instance**:
- Name `equeue`; image **Ubuntu Server 24.04 LTS**, architecture **64-bit (Arm)**; type **t4g.small**.
- Key pair: create one (`equeue`, `.pem`) and keep the file safe: it is the only way in.
- Network: create a security group with **SSH (22) from My IP**, **HTTP (80) and HTTPS (443) from Anywhere**. Do not
  open 3000 or 4000.
- Storage 20 GB gp3. **Advanced details → IAM instance profile: `equeue-server`**.

Then **Elastic IPs → Allocate → Associate** with the instance, so the address never changes.

### 6b. Point the domain at it
In your DNS: an **A record** `queue` → the Elastic IP. Do this before 6e: Caddy needs it to get the HTTPS certificate.
(No domain yet? `<ip-with-dashes>.sslip.io`, e.g. `13-250-10-20.sslip.io`, points at the IP and works for a test.)

### 6c. Install what the server needs
```bash
ssh -i equeue.pem ubuntu@<elastic-ip>

# 2 GB of swap, so building the web app fits in memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Node.js 26 (the version used in development) and pnpm
curl -fsSL https://deb.nodesource.com/setup_26.x | sudo -E bash -
sudo apt-get install -y nodejs git
sudo npm install -g pnpm@12.29.0

# Caddy (web server with automatic HTTPS), from its official package repository
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy
```

### 6d. Get the code and configure it
A read-only **deploy key** lets the server pull the private repo:
```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ''
cat ~/.ssh/id_ed25519.pub     # GitHub → repo → Settings → Deploy keys → Add (leave "write access" off)
sudo mkdir -p /srv/equeue && sudo chown ubuntu:ubuntu /srv/equeue
git clone git@github.com:ram1017/eQueue.git /srv/equeue
```
Create the settings file `/srv/equeue/.env` (`nano /srv/equeue/.env`), then `chmod 600 /srv/equeue/.env`:
```
NODE_ENV=production
DATABASE_URL=<Neon pooled URL>
REDIS_URL=<Upstash rediss:// URL>
AUTH_SECRET=<output of: openssl rand -base64 32>
WEB_ORIGINS=https://queue.example.com
RESEND_API_KEY=<re_…>
EMAIL_FROM=eQueue <noreply@example.com>
AWS_REGION=ap-south-1
SQS_PERSIST_BOOKING_URL=https://sqs.ap-south-1.amazonaws.com/<account-id>/persist-booking
SQS_BOOKING_STATUS_URL=https://sqs.ap-south-1.amazonaws.com/<account-id>/booking-status
SQS_EVENT_CLOSED_URL=https://sqs.ap-south-1.amazonaws.com/<account-id>/event-closed
SQS_NOTIFY_QUEUE_OPEN_URL=https://sqs.ap-south-1.amazonaws.com/<account-id>/notify-queue-open
```
The API refuses to start in production without a Resend key, with a `resend.dev` sender, or with local queue URLs: a
wrong value shows up as a clear message in its log, not as a half-working site.

Build:
```bash
cd /srv/equeue
pnpm install --frozen-lockfile --filter "api..." --filter "web..."
pnpm turbo run build --filter=api --filter=web
```
The two filters leave out the phone app (`apps/mobile`), which the server never runs.

### 6e. Run them as services
`sudo nano /etc/systemd/system/equeue-api.service`:
```ini
[Unit]
Description=eQueue API
After=network-online.target

[Service]
User=ubuntu
WorkingDirectory=/srv/equeue/apps/api
Environment=NODE_ENV=production
ExecStart=/usr/bin/node dist/main.js
Restart=always

[Install]
WantedBy=multi-user.target
```
`sudo nano /etc/systemd/system/equeue-web.service`:
```ini
[Unit]
Description=eQueue web
After=network-online.target

[Service]
User=ubuntu
WorkingDirectory=/srv/equeue/apps/web
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=/srv/equeue/apps/web/node_modules/.bin/next start
Restart=always

[Install]
WantedBy=multi-user.target
```
The web app reaches the API at `http://localhost:4000` by default, so it needs no other settings.

`sudo nano /etc/caddy/Caddyfile` (replace the whole file):
```
queue.example.com {
	# The API, without the /api prefix. Caddy streams the live tracker (text/event-stream) as it comes.
	handle_path /api/* {
		reverse_proxy localhost:4000
	}
	handle {
		encode zstd gzip
		reverse_proxy localhost:3000
	}
}
```
Start everything:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now equeue-api equeue-web
sudo systemctl reload caddy
curl https://queue.example.com/api/health      # {"status":"ok"}
```
If something fails: `journalctl -u equeue-api -n 50` (or `equeue-web`, `caddy`).

## Step 7: The worker on Lambda
### 7a. Package it (on your laptop, in the repo)
```bash
pnpm turbo run build --filter=worker
rm -rf /tmp/equeue-worker
pnpm --config.node-linker=hoisted --filter worker deploy --prod /tmp/equeue-worker
(cd /tmp/equeue-worker && zip -qr ~/equeue-worker.zip dist node_modules package.json)
```
`node-linker=hoisted` gives a plain `node_modules` without symlinks, which Lambda needs. The package is ~66 MB
unzipped (the limit is 250 MB).

### 7b. A role for the functions
Already made in step 5 (`equeue-worker`).

### 7c. Five functions from the same zip
**Lambda → Create function** five times: runtime **the newest Node.js** offered (24.x or newer), architecture
**arm64**, **Change default execution role → Use an existing role** → `equeue-worker`. Then on each: **Upload from → .zip file** (`equeue-worker.zip`), and under
**Runtime settings → Edit** set the handler:

| Function | Handler | Timeout | Trigger |
|---|---|---|---|
| `equeue-persist-booking` | `dist/lambda.handler` | 30 s | SQS `persist-booking` |
| `equeue-booking-status` | `dist/lambda.bookingStatusHandler` | 30 s | SQS `booking-status` |
| `equeue-event-closed` | `dist/lambda.eventClosedHandler` | 30 s | SQS `event-closed` |
| `equeue-notify-queue-open` | `dist/lambda.notifyQueueOpenHandler` | 60 s | SQS `notify-queue-open` |
| `equeue-reconcile` | `dist/lambda.reconcileHandler` | 60 s | EventBridge schedule (step 8) |

On every function: **Configuration → General**: memory 512 MB and the timeout above. **Environment variables**:
```
NODE_ENV=production
DATABASE_URL=<Neon pooled URL>
REDIS_URL=<Upstash rediss:// URL>
RESEND_API_KEY=<re_…>
EMAIL_FROM=eQueue <noreply@example.com>
WEB_URL=https://queue.example.com
```
(`REDIS_URL` is used only by reconcile; the other functions never connect to Redis.)

For the four queue functions: **Add trigger → SQS** → the queue, **batch size 10**, **Report batch item failures: on**
(one bad message is retried alone, not the whole batch), **maximum concurrency 2** (keeps Neon's free tier calm).

## Step 8: The reconcile schedule
**EventBridge → Scheduler → Create schedule**: name `equeue-reconcile`, **recurring, rate-based, every 5 minutes**,
flexible time window off → target **AWS Lambda Invoke** → `equeue-reconcile`, payload `{}` → let it create its role.
Every 5 minutes (not every minute as locally) keeps Upstash well inside its free commands.

## Step 9: Check it end to end
1. Open `https://queue.example.com`, sign in: the code email arrives from your domain.
2. Create an event, open it, and join from your phone (mobile data, not Wi-Fi, to test a real outside visitor).
3. Neon → **Tables → bookings**: the booking appears within a few seconds (API → SQS → Lambda → Postgres works).
4. Start the event and press Next: the phone's tracker moves on its own (the live stream works through Caddy).
5. Lambda → `equeue-reconcile` → **Monitor → View CloudWatch logs**: one `reconcile` line every 5 minutes.
6. SQS: every `-dlq` queue shows 0 messages.

## Updating later
- **Web and API:** push to GitHub, then on the server:
  ```bash
  cd /srv/equeue && git pull && pnpm install --frozen-lockfile --filter "api..." --filter "web..." \
    && pnpm turbo run build --filter=api --filter=web \
    && sudo systemctl restart equeue-api equeue-web
  ```
- **A new migration:** run it from your laptop first (step 1.3), then update the server.
- **Worker:** repeat 7a and upload the new zip to each of the five functions.

## Pausing and removing
- **Pause (cheapest):** EC2 → stop the instance; EventBridge → disable the schedule. Neon and Upstash sleep by
  themselves. The Elastic IP and disk still cost ~$5 a month.
- **Remove all:** terminate the instance, release the Elastic IP, delete the 5 functions, 8 queues, the schedule and
  the two roles; delete the Neon project and the Upstash database.

## Later, for a public launch
See `docs/improvements.md` (Part 2): alarms and monitoring (`docs/operations.md`), 2+ API instances behind a load
balancer, a staging copy for the drills.
