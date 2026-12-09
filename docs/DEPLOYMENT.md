# Production Deployment Guide (Supabase + Razorpay + Vercel `bom1`)

**Project:** Darbhanga Multi-Speciality Hospital — Smart OPD Queue & Paperless EMR System  
**Target Region:** Mumbai (`ap-south-1` on Supabase, `bom1` on Vercel) for lowest latency in Darbhanga, Bihar

---

## Step 1: Provision Supabase Project (Database, Auth & Realtime)

1. Create a new project in [Supabase Dashboard](https://supabase.com/dashboard) selecting **South Asia (Mumbai — `ap-south-1`)**.
2. Open **SQL Editor** in Supabase and execute the two migration files in exact order:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_rls_and_realtime.sql`
3. Verify Realtime is enabled under **Database -> Replication -> `supabase_realtime`** for `appointments` and `room_queue_state`.
4. Copy your project keys from **Project Settings -> API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only secret)

---

## Step 2: Configure Razorpay (India UPI / Cards / Netbanking)

1. In [Razorpay Dashboard](https://dashboard.razorpay.com), copy your API Keys (**Account & Settings -> API Keys**):
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID` (`rzp_test_...` for staging or `rzp_live_...` for live hospital payments)
   - `RAZORPAY_KEY_SECRET` (server-only secret for HMAC-SHA256 verification)

---

## Step 3: Seed Hospital Departments, Doctors & Staff into Supabase

Create a temporary `.env.local` in the project root (never commit it to Git) using `.env.production.example`:

```env
NEXT_PUBLIC_BACKEND_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_or_live_key
RAZORPAY_KEY_SECRET=your-razorpay-secret
AUTH_SESSION_SECRET=replace-with-64-hex-chars
```

Run the seed script once to create Auth users, staff profiles, departments, and sample OPD queue entries:

```bash
npm run seed
```

> **Important:** Change the seeded staff passwords in **Supabase Authentication -> Users** before opening the hospital portal to live public traffic.

---

## Step 4: Deploy to Vercel (`bom1` Mumbai)

### Option A: Deploy Directly from This Folder via Vercel CLI (No Git Required)
```bash
npx vercel login
npx vercel --prod
```
During setup, add all variables from `.env.production.example` in **Vercel Project Settings -> Environment Variables** (`Production` + `Preview`), then redeploy (`npx vercel --prod`) so build-time `NEXT_PUBLIC_*` variables are baked into the bundle.

### Option B: Deploy via GitHub + Vercel Dashboard
1. Initialize Git and push to a private repository:
   ```bash
   git init
   git add .
   git commit -m "Initial production release: Darbhanga Smart OPD & Paperless EMR"
   git remote add origin <your-private-repo-url>
   git push -u origin main
   ```
2. In [Vercel New Project](https://vercel.com/new), import the repository (`vercel.json` automatically configures Mumbai `bom1` region and security headers).
3. Paste all environment variables from `.env.production.example` and click **Deploy**.

---

## Step 5: Post-Deployment Production Verification

1. Visit `https://<your-domain>/api/health` and confirm:
   - `"status": "ok"`
   - `"backend": "supabase"`
   - `"departments_count": 5`, `"doctors_count": 4`
2. Open `https://<your-domain>/` -> book an OPD test token via Razorpay -> verify `/track/[reference_no]` and `/tv/101` update live.
3. Log into `https://<your-domain>/portal/login` and verify `/portal/desk`, `/portal/triage`, `/portal/doctor`, and `/portal/admin`.
