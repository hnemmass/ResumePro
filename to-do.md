The session is already saved, so:

1. Type /exit
2. In the terminal, run cd ~/ResumePRO && claude
3. Type /ecc:resume-session ~/.claude/session-data/2026-12-12-resumepro-phase1-session.tmp
4. Type Start task 4 of .claude/plans/resumepro-v1.plan.md with ecc:tdd-workflow

While Claude builds sign-in: set up Google

1. At https://console.cloud.google.com, create a project called ResumePro.
2. Set up the consent screen as External and add your own email as a test user.
3. Create an OAuth client of type Web application with:
   - JavaScript origin: http://localhost:3000
   - Redirect URI: http://localhost:3000/api/auth/callback/google
4. Run openssl rand -base64 32 to make a secret.
5. Run nano .env.local and add:
GOOGLE_CLIENT_ID=  
GOOGLE_CLIENT_SECRET=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000

Fill in the first three values there, and never paste them into the chat.

Later, in this order

┌───────────────────────────┬───────────────────────────────────────────────┐
│          Before           │                    You do                     │
├───────────────────────────┼───────────────────────────────────────────────┤
│ Task 5 (screens)          │ Run sudo npx playwright install-deps chromium │
├───────────────────────────┼───────────────────────────────────────────────┤
│ Task 6 (automatic checks) │ Create the GitHub repository                  │
├───────────────────────────┼───────────────────────────────────────────────┤
│ Task 7 (go live)          │ Create Neon, Resend and Vercel accounts       │
└───────────────────────────┴───────────────────────────────────────────────┘

The exact commands, and the prompt for every later step including reviews, are in
docs/NEXT-STEPS.md.

Two other things for you:
- On December 15, ask Claude to apply the Next.js security patch.
- Ask five job seekers to let you tailor their resume by hand. Nothing yet shows that people
  want this, and only you can find out.                                                  
The test database is still running; pnpm db:down stops it if you're done for the day. If anything in the saved session or these steps looks wrong, tell me before you exit.