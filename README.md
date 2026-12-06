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
   - `HF_API_KEY` = your NEW Hugging Face token
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the env vars apply.
6. Open `https://YOUR-SITE.vercel.app/setup`, create the admin account (needs `SETUP_TOKEN`).
7. Log in → **Admin → Works** → add your work. Put your photo at `public/assets/images/profile.jpg` and push.

Never commit real secrets. `.env.example` lists the variables; `.gitignore` already excludes `.env*`.
