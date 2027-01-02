# Party Command Center

A run-the-night app for whoever is hosting. Plan the party, then keep one page open on your phone that says what is due now, who has arrived, and what is running low. It works with no account and keeps everything on your device.

**Works with [party-planner](https://github.com/hondoentertainment/party-planner).** party-planner is for the weeks before: guest pages, RSVPs, shared planning. In the last week its Overview offers **Run the night**, which opens this app with the door list and day-of tasks. Afterwards, Post-party sends the head count back, and party-planner uses it to plan the next one. The event travels inside the link, so neither app needs the other's database. This app also works alone, with no sign-up.

## What it does

- **Live**: a countdown, then the timeline against the clock. Late tasks are split from what is next, with one tap to mark each done. Shows the playlist for this part of the night, the head count with plus-ones, and restock flags that co-hosts see too. **Cues** keep the screen on and chime as each task comes due, and one tap moves everything left when the night runs late. Works offline once opened.
- **Plan**: name, start time, place, and theme. The start time drives the timeline, calendar exports, and Live.
- **Timeline, budget, invites, team roles, food, drinks, decor, cleaning, music, games, venue, entry, photos, post-party**: one page each. Any of them can be switched off by an admin.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173 and choose **Continue locally**. No keys are needed for that. Parties made this way stay in that browser.

## Checks

```bash
npm run lint
npm run test:run
npm run build
npm run test:e2e   # browser tests; first time: npx playwright install chromium
```

GitHub runs all four on every pull request.

## Where things are

| Path | What |
| --- | --- |
| `src/services/runOfNight.ts` | What is due, the head count, and the playlist, as plain functions |
| `src/state/reducer.ts` | Every change to a party |
| `src/state/PartyContext.tsx` | Loading, saving, and co-host updates |
| `src/pages/modules/` | One file per page |
| `server/` | Optional API for other projects; needs the keys in `.env.example` |

## Accounts and sharing (optional)

### Supabase Auth (Email / Password & Magic Link)

1. **Create a Supabase project** at [supabase.com](https://supabase.com) and copy the project URL and anon key from Settings → API. Add them to `.env`:

   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

2. **Enable email confirmation**: In Supabase Dashboard → Authentication → Providers → Email, ensure **Confirm email** is enabled. When enabled, new sign-ups receive a confirmation email and must click the link before they can sign in. (This is the default for hosted Supabase.)

3. **Redirect URLs**: In Supabase Dashboard → Auth → URL Configuration:
   - Add your redirect URLs to the allow list:
     - `http://localhost:5173/auth/callback` (dev)
     - `http://127.0.0.1:5173/auth/callback` (alternate localhost)
     - Your production URL + `/auth/callback` (e.g. `https://mysite.com/auth/callback`)
   - Set **Site URL** to your app’s base URL (e.g. `http://localhost:5173` for dev, or your production URL).

4. **Tables**: Run every migration in `supabase/migrations/`, in order, via Supabase SQL Editor or CLI.

   **Note**: For production, configure custom SMTP (Auth → Email Templates → SMTP Settings) if you need reliable delivery and branding. Supabase’s built-in email works but has rate limits.

   **Email confirmation not working?**
   - **Redirect URL must be allowed**: Add `https://party-commander.vercel.app/auth/callback` (or your production URL) to Auth → URL Configuration → Redirect URLs. Without this, Supabase will not redirect users back to your app.
   - **Site URL**: Set Site URL to your production URL (e.g. `https://party-commander.vercel.app`), not `localhost`.
   - **Check spam**: Confirmation emails often land in spam. Supabase built-in email has rate limits (≈2/hour).
   - **Click immediately**: Some email clients prefetch links, which can invalidate the token. Ask users to click the link right after receiving it.

### Deployment (GitHub + Vercel)

1. **Push to GitHub** (if needed):
   ```powershell
   git add .
   git commit -m "Prepare for deployment"
   git push origin main
   ```

2. **Deploy to Vercel**:
   - Go to [vercel.com](https://vercel.com) and sign in with GitHub.
   - Click **Add New** → **Project** and import `hondoentertainment/party-commander` (or your repo).
   - Vercel auto-detects Vite. Root directory, build command, and output are set via `vercel.json`.
   - Add environment variables under Project → Settings → Environment Variables:
     - `VITE_SUPABASE_URL` (Production + Preview)
     - `VITE_SUPABASE_ANON_KEY` (Production + Preview)
   - Deploy. Pushes to `main` deploy to production; other branches/PRs get preview URLs.

3. **Update Supabase redirect URLs**: Add your Vercel URL(s) in Supabase Auth → URL Configuration, e.g.:
   - `https://your-app.vercel.app/auth/callback`
   - `https://*.vercel.app/auth/callback` (for preview deployments, if your plan supports wildcards)

### AI budget tips (optional)

Set `VITE_GEMINI_API_KEY` to turn on budget tips. Anything starting with `VITE_` is sent to every visitor's browser, so restrict that key to your site in Google AI Studio.
