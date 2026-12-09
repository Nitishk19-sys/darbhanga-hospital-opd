# Maintenance, Backup & Disaster Recovery Runbook

**Facility:** Darbhanga Multi-Speciality Hospital (Darbhanga, Bihar – PIN: 846004)  
**System:** Smart OPD Queue & Paperless EMR System  
**Deployment Stack:** Vercel (Mumbai `bom1`) + Supabase PostgreSQL (`ap-south-1` Mumbai) + Razorpay India

---

## 1. Daily Automated Backup Procedures

### 1.1 Cloud Production (Supabase PostgreSQL)
1. **Point-in-Time Recovery (PITR) & Daily Snapshots:**
   - Enable Supabase Pro **Daily Backups** + **PITR (WAL Archiving)** in the Supabase Dashboard (`Project Settings -> Database -> Backups`).
   - Retention window: Minimum **30 days** continuous WAL history, plus **7-year archival exports** for EMR compliance under Indian clinical record guidelines.
2. **Encrypted Daily Logical Export (`pg_dump`):**
   - Schedule a nightly cron job at **02:00 AM IST** (post-OPD closure) to dump schema + clinical data:
     ```bash
     pg_dump "$SUPABASE_DB_URL" \
       --format=custom \
       --no-owner \
       --no-privileges \
       --file="dbh-emr-$(date +%F).dump"
     ```
   - Encrypt backups at rest before offloading to cold object storage (AES-256 / GPG):
     ```bash
     gpg --symmetric --cipher-algo AES256 "dbh-emr-$(date +%F).dump"
     rm -f "dbh-emr-$(date +%F).dump"
     ```
   - **Never** commit database dumps or `.env*` secrets into Git repositories.

### 1.2 Local Standalone / Hospital LAN Backup (`.data/pglite`)
If running in standalone local hospital server mode:
- Stop the Node service gracefully (`Ctrl+C` or `pm2 stop darbhanga-opd`) or snapshot the `.data/pglite` directory nightly at 02:00 AM IST into an encrypted external SSD / NAS.

---

## 2. Disaster Recovery & Point-in-Time Restore

### 2.1 Restoring from Encrypted Logical Backup
1. Decrypt the backup archive into a secure staging host:
   ```bash
   gpg --decrypt "dbh-emr-YYYY-MM-DD.dump.gpg" > restore.dump
   ```
2. Provision a clean target PostgreSQL / Supabase database and apply migrations first (`0001_initial_schema.sql`, `0002_rls_and_realtime.sql`) OR restore directly:
   ```bash
   pg_restore --dbname="$TARGET_DB_URL" --clean --if-exists --no-owner restore.dump
   ```
3. Verify RLS enforcement immediately after restore:
   ```sql
   SELECT tablename, rowsecurity
   FROM pg_tables
   WHERE schemaname = 'public';
   ```
   Confirm `rowsecurity = true` on all 9 tables (`departments`, `profiles`, `family_accounts`, `patients`, `appointments`, `vitals`, `medical_records`, `room_queue_state`, `payment_transactions`).
4. Verify GIN full-text index health on `medical_records`:
   ```sql
   REINDEX INDEX public.idx_medical_records_fts;
   ANALYZE public.appointments;
   ANALYZE public.medical_records;
   ```

---

## 3. Daily OPD Queue Operations & Monitoring

### 3.1 Morning Pre-OPD Checklist (07:45 AM IST)
- Verify `/api/health` returns HTTP `200` and `"status": "ok"`.
- Verify waiting lounge TV monitors (`/tv/101`, `/tv/102`, `/tv/103`, `/tv/104`) show `CONNECTED` status badge and audio chime is unmuted.
- Verify Reception thermal receipt printer (80mm roll) test print renders cleanly without margins clipping.

### 3.2 Hospital Wi-Fi Drop & Realtime Recovery
- The live tracker (`/track/[reference_no]`), Lounge TV (`/tv/[room_no]`), and Doctor Console (`/portal/doctor`) automatically attempt exponential-backoff reconnection and sync every 15s while visible.
- If a doctor's tablet goes offline briefly, clicking `[Call Next Patient]` reconciles from authoritative PostgreSQL state upon reconnect.

### 3.3 Razorpay Payment Reconciliation
- Every online booking writes an immutable audit row into `public.payment_transactions` keyed by `idempotency_key` and `razorpay_order_id`.
- At 06:00 PM IST daily, compare `/portal/admin` **Razorpay Revenue** against the **Razorpay Dashboard Settlements** report. Any `CREATED` transaction without a `VERIFIED` status represents an abandoned checkout where no queue token was consumed.

---

## 4. Security & DPDPA 2023 Compliance Maintenance
- Rotate `AUTH_SESSION_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` every 90 days in Vercel Environment Variables (`bom1`).
- Never disable Row-Level Security on clinical tables (`medical_records`, `vitals`, `patients`).
- Periodically audit `profiles.active` to revoke access immediately when staff members leave or change shifts.
