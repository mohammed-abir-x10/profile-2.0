# Portfolio for Vercel (static pages + Node serverless API)

Stack: plain HTML/CSS/JS in `public/`, API in `api/`, Neon Postgres (database), Vercel Blob (images).

## Deploy
1. Push this folder to a GitHub repo (the repo root must contain `package.json` and `vercel.json`).
2. Vercel dashboard → **Add New → Project** → import the repo → Framework Preset: **Other** → Deploy.
3. In the project's **Storage** tab:
   - Create / connect **Neon** (Postgres). It adds `DATABASE_URL` automatically. Open the Neon **SQL Editor**, paste `database.sql`, run it.
   - Create a **Blob** store. It adds `BLOB_READ_WRITE_TOKEN` automatically.
4. **Settings → Environment Variables**, add:
   - `SESSION_SECRET` = random string, 32+ characters
   - `SETUP_TOKEN` = random string, 16+ characters (used once, to create the first admin)
   - `GOOGLE_CLOUD_VISION_API_KEY` = your Google Cloud Vision API key (scoreboard OCR)
   - `HF_API_KEY` = your Hugging Face token (image generation only)
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the env vars apply.
6. Open `https://YOUR-SITE.vercel.app/setup`, create the admin account (needs `SETUP_TOKEN`).
7. Log in → **Admin → Works** → add your work. Put your photo at `public/assets/images/profile.jpg` and push.

Never commit real secrets. `.env.example` lists the variables; `.gitignore` already excludes `.env*`.


## New community + esports features
After deploying the updated code, run the **entire updated `database.sql`** in the Neon SQL Editor (it uses `IF NOT EXISTS` / additive migrations and can be run on the existing database).
Add these Vercel environment variables for password recovery:
- `RESEND_API_KEY` = API key from Resend
- `RESEND_FROM_EMAIL` = a verified sender address in Resend
- `PUBLIC_SITE_URL` = your site's full URL, e.g. `https://your-site.vercel.app`

The navbar now links to Games, Esports, Image Generator and Dashboard. Admins can publish results at `/esports-admin`; users can edit their display name and avatar at `/profile`. Profile and esports uploads use Vercel Blob. Upload limit is 4 MB per file; MP4 videos and common image formats are supported.
Password recovery requires the Resend settings above. Without them, the request endpoint returns a configuration error rather than silently pretending an email was sent.

Chess currently provides a movable board practice mode only; legal chess rules/checkmate validation are not implemented. Tic Tac Toe is playable.

## Esports team profile and roster update

After deploying this version, run the latest `database.sql` in Neon SQL Editor (it uses `CREATE TABLE IF NOT EXISTS`, so it is safe to run again). Then open `/esports` while logged in as the admin. The admin-only panel lets you set the team name/logo and manage roster members. Public visitors see only active members' photos, in-game names, real names and UIDs. Contact email, phone and private notes are returned only to authenticated admin sessions. Team logos and roster photos use the existing Vercel Blob upload endpoint and are limited to 4 MB each.

## Esports scoreboard + private scrim finance update

1. Run the updated `database.sql` in the Neon SQL Editor. It adds the PLC/MP/Booyah fields and the separate `esports_scrim_finance` ledger.
2. In Vercel Environment Variables, keep `ASHBORNE_READ_WRITE_TOKEN` configured for temporary scoreboard image deletion and set `GOOGLE_CLOUD_VISION_API_KEY` for scoreboard OCR. `HF_API_KEY` remains for image generation only.
3. Redeploy the project after updating the files.

The finance API (`/api/esports-finance`) checks the signed-in user's admin role on every request. Finance entries are stored separately from public esports results and are not returned by `/api/esports`. The temporary OCR screenshot is deleted after processing; if OCR cannot extract a valid team row, the API returns an error instead of fabricated demo values.
