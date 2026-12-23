# Moving ResumePro off Vercel to its own server (runbook)

**Done on 2026-12-22.** ResumePro runs on the shared server, its data moved off Neon, and Vercel
no longer builds or serves it. This runbook stays as the record and for rebuilding the server.

Vercel's free Hobby plan is for non-commercial projects, and Pro costs $20 a month. This runbook
moves ResumePro to the same small server planned for Billing Watchdog (Hetzner CX23, about €6 a
month), so one server runs both. Nothing here deploys by itself: **you (Hamza) run these steps**.
Steps marked **[Hamza]** need an account, a payment, a DNS change or a real secret. The only paid
step is renting the server, and it comes as late as possible.

```
internet ──80/443──> Caddy (HTTPS, Let's Encrypt) ──> app (Next.js) ──> Neon at first, then Postgres here
                     the server's one front door       cron (calls the daily cleanup at 03:00 UTC)
                     (Billing Watchdog joins later)    migrate (runs once per deploy, then exits)
```

Files: `Dockerfile`, `deploy/compose.yml` (the stack), `deploy/Caddyfile`, `deploy/env.example`
(settings), `deploy/app.env.example` (secrets), `deploy/scripts/` (secrets, deploy, rollback,
backup, database move), `deploy/sites/` (other sites on the server). Settings live in
`deploy/.env` and secrets in `deploy/app.env` and `deploy/secrets/`. All three stay on the
server and are never committed. The CI workflow "Server stack" builds and starts this whole
stack on every push, so a change that breaks it shows up before it reaches the server.

## What changes compared with Vercel

| On Vercel | On the server |
|---|---|
| Vercel builds and deploys every push to `main` | You run `git pull && deploy/scripts/deploy.sh` on the server (part 6) |
| Vercel's build runs `prisma migrate deploy` (`scripts/vercel-build.mjs`) | The `migrate` service does it before the app starts |
| Vercel's cron calls the daily cleanup (`vercel.json`) | The `cron` service calls it at 03:00 UTC (`scripts/daily-cleanup.mjs`) |
| `www.resumepro.dev` redirects to `resumepro.dev` (`vercel.json`) | Caddy does the same (`deploy/Caddyfile`) |
| Vercel makes the HTTPS certificate | Caddy gets one from Let's Encrypt, free, and renews it |
| Neon database `resumepro-prod` | Neon at first (nothing to copy), then Postgres on the server (part 4) |
| Time limits per request (`maxDuration`) | No limits; long tailorings simply run |

Nothing else in the app depends on Vercel: no image optimisation, edge functions, blob storage
or Vercel analytics. Google sign-in, Resend email and Turnstile keep working because the domain
stays the same.

**Where the database should live.** Postgres on the server, a few days after the switch (part 4).
Neon's Free plan allows 100 compute-hours a month; once they're used up, Neon suspends the
database until the next month, which would take the site down
([Neon's Free plan](https://neon.com/docs/introduction/free-plan)). Postgres on the server has no
such cap and costs nothing extra. The trade-off: backups become yours (part 5 sets them up).
Neon stays untouched as a fallback until you delete it.

## Checklist: what only Hamza can do

- [x] **[Hamza]** Copy the production values from Vercel and Neon (part 1). Free.
- [x] **[Hamza]** Rent the server (part 2). **Paid, about €6 a month: do it last, right before the first deploy.** If Billing Watchdog's server already exists, use it and skip renting.
- [x] **[Hamza]** Point `resumepro.dev` at the server in Cloudflare (part 3). I ask before this step.
- [x] **[Hamza]** Move the data off Neon (part 4), then set up nightly backups (part 5).
- [x] **[Hamza]** Turn off Vercel (part 7). Domains, cron jobs and Git disconnected; the repo
  no longer has `vercel.json` or `scripts/vercel-build.mjs`.
- [ ] **[Hamza]** Optional: a free uptime monitor on `https://resumepro.dev/api/health`.

## 1. Before the server: copy the production values [Hamza, free]

Keep these in your password manager, never in a chat or a commit.

1. **Vercel:** vercel.com → project **resumepro** → **Settings** → **Environment Variables**. For each
   name below, open the **Production** value with the eye icon and copy it:
   `BETTER_AUTH_SECRET`, `FREE_RESUME_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `RESEND_API_KEY`, `EMAIL_FROM`, `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`,
   `TURNSTILE_SECRET_KEY`, `TAILOR_EMAILS`, and anything added later (such as `ADMIN_EMAILS`).
   `CRON_SECRET` isn't needed: the server makes its own.
   - A value marked **Sensitive** can't be shown again. For an API key, make a new one in that
     service (Resend, Anthropic console, Google Cloud console, Cloudflare Turnstile). For
     `BETTER_AUTH_SECRET`, a new one (`openssl rand -base64 32`) signs everyone out once, and Google
     sign-ins stored before can't be read; people just sign in again. For `FREE_RESUME_SECRET`, a
     new one forgets who has used the free analysis, so they can use it once more.
2. **Neon:** console.neon.tech → project **resumepro-prod** → **Connect**. Copy the string with
   **Connection pooling** on (its host has `-pooler`): that's `DATABASE_URL`. Switch pooling off and
   copy again: that's `DIRECT_URL`.
3. **Cloudflare DNS check:** dash.cloudflare.com → **resumepro.dev** → **DNS** → **Records**. Note the
   records named `resumepro.dev` and `www` that point at Vercel (usually an A record to `76.76.21.21`
   or a CNAME to `cname.vercel-dns.com`). Leave everything else alone: the MX and TXT records are
   Resend's sign-in email. If there's a **CAA** record, it must allow `letsencrypt.org`.

## 2. The server [Hamza, paid]

One server for both sites. If you set it up for Billing Watchdog already, skip to "Get the code".

- **Rent it:** follow Billing Watchdog's runbook, `docs/deploy.md` sections 1 and 1a in that repo:
  Hetzner Cloud **CX23** (2 vCPU, 4 GB RAM, 40 GB disk, x86, Ubuntu 24.04), its firewall
  (TCP 22, 80, 443 and UDP 443), your SSH key, then your own user. Pick **Nuremberg** or
  **Falkenstein**: both are close to Neon's Frankfurt region. OVHcloud VPS-1 (its section 1b) if
  CX23 is out of stock.
- **Swap, firewall, updates, Docker:** the same section 1 there. In short:
  ```sh
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw allow 443/udp && sudo ufw enable
  sudo apt install -y unattended-upgrades
  # Docker Engine + Compose: https://docs.docker.com/engine/install/ubuntu/ ("Install using the apt repository")
  sudo usermod -aG docker "$USER"   # then log out and back in
  docker compose version            # v2 or newer
  ```
- **Memory:** both stacks' limits add up to about 3.3 GB (ResumePro: app 1 GB, Postgres 512 MB,
  migrate 512 MB for a few seconds, Caddy and cron 256 MB; Billing Watchdog about 1.5 GB). Limits are
  ceilings, not what they use; a quiet stack uses far less. The swap file covers building on the
  server.

### Get the code

```sh
sudo mkdir -p /opt/resumepro && sudo chown "$USER" /opt/resumepro
git clone git@github.com:hnemmass/ResumePro.git /opt/resumepro
cd /opt/resumepro
```

The repo is private, so give the server a read-only deploy key:
`ssh-keygen -t ed25519 -f ~/.ssh/resumepro -N ''`, add `~/.ssh/resumepro.pub` in GitHub → ResumePro
→ **Settings** → **Deploy keys** → **Add deploy key** (leave "Allow write access" off), then tell SSH
to use it:

```sh
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/resumepro
EOF
```

(With Billing Watchdog on the same server, use a `Host` alias per repo, as its runbook shows.)

### Settings and secrets

```sh
cp deploy/env.example deploy/.env && nano deploy/.env     # DOMAIN=resumepro.dev, ACME_EMAIL=your email
deploy/scripts/init-secrets.sh                            # makes deploy/app.env and the Postgres password
nano deploy/app.env                                       # paste the values from part 1
```

In `deploy/app.env`, put Neon's pooled string in `DATABASE_URL` and the direct one in `DIRECT_URL`.
No quotes around values. `deploy.sh` refuses to start and names any value still empty.

### First deploy

```sh
deploy/scripts/deploy.sh
```

The first build takes several minutes. It ends with every service healthy. Until part 3, the site
isn't reachable at `resumepro.dev` (that still points at Vercel), and Caddy logs that it can't get a
certificate yet: that's expected. Check the app from the server itself:

```sh
docker compose -f deploy/compose.yml exec -T app node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>console.log(r.status))"
docker compose -f deploy/compose.yml exec -T cron node scripts/daily-cleanup.mjs --once   # "[cleanup] done" means the database works
```

Vercel and the server now both use the same Neon database. That's fine: no data is copied, so
switching back is only a DNS change.

## 3. Switch resumepro.dev to the server [Hamza, I ask first]

1. Cloudflare → **resumepro.dev** → **DNS** → **Records**.
2. Edit the `resumepro.dev` record (the apex, `@`): type **A**, content = the server's IPv4 address,
   **Proxy status: DNS only** (grey cloud), TTL Auto. If it was a CNAME to Vercel, delete it and add
   this A record.
3. If the server has IPv6, add an **AAAA** record for `resumepro.dev` with its IPv6 address, DNS only.
4. Edit `www`: type **CNAME**, target `resumepro.dev`, DNS only.
5. Leave every MX and TXT record as it is.

Keep both records **DNS only**. With Cloudflare's proxy (orange cloud) in front, Caddy can't get its
certificate, and every visitor would share Cloudflare's addresses for the per-address sign-in limits.

Within a few minutes Caddy gets the certificate by itself. Check: `https://resumepro.dev/api/health`
shows `{"ok":true}`, sign in with an email link and with Google, import a resume, tailor, and export a
PDF. **To go back:** put the old Vercel records back; nothing else changed.

## 4. Move the data off Neon [Hamza]

Wait a day after part 3, so no visitor still reaches Vercel through an old DNS answer. Pick a quiet
moment: the site is down for the few minutes this takes.

```sh
cd /opt/resumepro
deploy/scripts/move-db-from-neon.sh
```

It stops the app, copies every table from Neon into the server's empty Postgres, checks that each
table has the same number of rows, points `DATABASE_URL` at the server's Postgres, redeploys and
takes a first backup. If any step fails, it starts the app again on Neon and changes nothing. The
old settings are kept in `deploy/app.env.neon-backup`, and Neon keeps its copy untouched: keep it a
few weeks as a fallback, then delete the Neon project.

## 5. Backups (once the data is on the server) [Hamza]

```sh
sudo mkdir -p /var/backups/resumepro && sudo chown "$USER" /var/backups/resumepro
crontab -e
# add this line: every night at 02:30 server time
30 2 * * * /opt/resumepro/deploy/scripts/backup.sh >> $HOME/resumepro-backup.log 2>&1
```

Each backup is a compressed `pg_dump`, checked by reading it back, kept for 14 days
(`BACKUP_KEEP_DAYS`). `deploy.sh` also takes one before every deploy. Backups on the same server
don't survive losing the server: copy one off it now and then
(`scp server:/var/backups/resumepro/<newest>.dump .` from your laptop), or set up an off-server copy
later as Billing Watchdog's runbook describes (section 9).

To restore a dump: `docker compose -f deploy/compose.yml stop app cron`, then
`docker compose -f deploy/compose.yml exec -T db pg_restore -U resumepro -d resumepro --clean --if-exists --no-owner < FILE.dump`,
then `deploy/scripts/deploy.sh --no-backup`.

## 6. Updates and rolling back

Vercel deployed every push to `main`. Here you deploy by hand, after a pull request is merged:

```sh
cd /opt/resumepro && git pull && deploy/scripts/deploy.sh
```

Roll back to the previous deploy with `deploy/scripts/rollback.sh` (or give it a tag from
`deploy/.deploy-history`). It restarts the older app on the current database; migrations aren't
undone, which is fine for migrations that only add things.

When the app gets a new environment variable (for example the paywall's `ADMIN_EMAILS`), add it to
`deploy/app.env` and run `deploy.sh` again.

## 7. Turn off Vercel [Hamza]

After the server has run well for a few days: Vercel → project **resumepro** → **Settings** →
**Domains**: remove `resumepro.dev` and `www.resumepro.dev`. **Settings** → **Cron Jobs**: disable
them, since the old deployment would still run the cleanup against Neon. Then **Settings** → **Git**: disconnect
the repository, so pushes no longer build there (a Vercel production build would still migrate
Neon). Delete the project when you no longer want it as a fallback. Vercel Hobby costs nothing, so
there's no rush.

## 8. Sharing the server with Billing Watchdog

Only one program can hold ports 80 and 443. ResumePro's Caddy is the server's front door, so
Billing Watchdog runs without its own Caddy and its app joins ResumePro's `edge` network instead.
Deploy ResumePro first (it creates `edge`), then follow Billing Watchdog's runbook, `docs/deploy.md`
section 1c in that repo. In short, in Billing Watchdog's `deploy/.env` set `CADDY_REPLICAS=0`,
`EDGE_NETWORK=edge` and `EDGE_EXTERNAL=true`, deploy it, then add its site here:

```sh
cd /opt/resumepro
cp deploy/sites/billing-watchdog.caddy.example deploy/sites/billing-watchdog.caddy
nano deploy/sites/billing-watchdog.caddy      # its real domain
docker compose -f deploy/compose.yml exec caddy caddy reload --config /etc/caddy/Caddyfile
```

Its own Postgres, migrations, worker and backups stay in its own stack, unchanged.

Both apps are a compose service called `app`, and both sit on `edge`, so the name `app` reaches
either one at random there. That's why the front door sends resumepro.dev to `resumepro-app` and
Billing Watchdog's site to `billing-watchdog-app`: each is a name only one app has. Never proxy to
plain `app` in a file under `deploy/sites/`. CI checks this with a decoy app (workflow "Server stack").

**If Billing Watchdog is already live with its own Caddy** (how the move went on 2026-12-22): start
ResumePro without its Caddy first (`docker compose -f deploy/compose.yml up -d --wait app cron`), write
`deploy/sites/billing-watchdog.caddy`, then in one go set the three settings in Billing Watchdog's
`deploy/.env`, run `docker compose -f deploy/compose.yml up -d --wait` there, and start ResumePro's
Caddy (`docker compose -f deploy/compose.yml up -d --wait caddy`). Billing Watchdog is unreachable for
the few seconds in between. Don't `export IMAGE_TAG` in your shell for this: the other stack would
pick it up.

## 9. Logs and troubleshooting

- Everything at a glance: `docker compose -f deploy/compose.yml ps`
- Logs: `docker compose -f deploy/compose.yml logs --tail 100 app` (or `caddy`, `migrate`, `cron`, `db`)
- `deploy.sh` says a value is empty: fill it in `deploy/app.env`.
- `migrate` fails: `docker compose -f deploy/compose.yml logs migrate`. On Neon, check that `DIRECT_URL`
  is the direct string (no `-pooler`).
- No certificate after part 3: check the DNS records are **DNS only** and point at this server, and that
  ports 80 and 443 are open in both ufw and Hetzner's firewall; then `docker compose -f deploy/compose.yml logs caddy`.
- Disk: `df -h /`. `deploy.sh` clears build cache older than a week. Remove image tags you'll never roll
  back to with `docker image ls resumepro-app` and `docker image rm`.
