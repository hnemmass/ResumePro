# Other sites on this server

ResumePro's Caddy (`deploy/Caddyfile`) is the server's only front door: it holds
ports 80 and 443. Any other site on the same server, such as Billing Watchdog,
gets a `*.caddy` file here and its app joins the `edge` Docker network.

Files ending in `.caddy` stay on the server (git ignores them). Copy an example,
fill in its domain, then reload Caddy:

```sh
cp deploy/sites/billing-watchdog.caddy.example deploy/sites/billing-watchdog.caddy
nano deploy/sites/billing-watchdog.caddy
docker compose -f deploy/compose.yml exec caddy caddy reload --config /etc/caddy/Caddyfile
```

The other stack must then not start a Caddy of its own (two can't both hold
ports 80 and 443), and its app must join `edge` under the name the file uses.
For Billing Watchdog that needs a small change in its own repo: see
`docs/deploy.md`, part 4.
