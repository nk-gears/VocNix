# Daily Supabase Backup & Restore Guide

VocNix runs on the **Supabase Free tier**, which does not include automated daily backups.  
The workflow [`.github/workflows/supabase-daily-backup.yml`](../.github/workflows/supabase-daily-backup.yml) creates a daily encrypted `pg_dump` backup at **16:30 UTC (22:00 IST / 10:00 PM IST)** and stores it as a **GitHub Actions Artifact** for **30 days**.

> **Security:** Plaintext backups are **never** committed to git. Archives are encrypted with **AES-256-CBC (PBKDF2, 100k iterations)** before upload.

---

## 1. One-Time Setup (GitHub Secrets)

Go to **GitHub → `nk-gears/VocNix` → Settings → Secrets and variables → Actions → New repository secret** and add:

### Secret 1: `SUPABASE_DB_URL`
1. Open your **Supabase Dashboard → Connect** (top bar).
2. Choose **Session pooler** (port `5432`) — **do NOT use the Direct connection URI**, because Supabase Free direct hosts are IPv6-only and GitHub Actions runners are IPv4-only.
3. Copy the URI and replace `[YOUR-PASSWORD]` with your Supabase database password:
   ```text
   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```

### Secret 2: `BACKUP_PASSPHRASE`
- Generate a strong random passphrase (and store a copy in your password manager — **you cannot decrypt backups without it!**):
  ```bash
  openssl rand -base64 32
  ```

### Optional Secrets: Push Encrypted Backup to FTP / FTPS *(currently disabled)*
FTP push is currently **on hold** (`if: false` in `.github/workflows/supabase-daily-backup.yml`), so backups are saved only inside **GitHub Actions Artifacts (30-day retention)**. When you want to enable FTP later, remove `if: false` and add these secrets:

| Secret | Required | Example / Default |
|---|---|---|
| `FTP_HOST` | Yes (for FTP) | `ftp.yourdomain.com` |
| `FTP_USER` | Yes (for FTP) | `vocnix-backup` |
| `FTP_PASSWORD` | Yes (for FTP) | Strong FTP password |
| `FTP_REMOTE_PATH` | Optional | `/backups/vocnix` (defaults to `/`; created automatically) |
| `FTP_PORT` | Optional | `21` |
| `FTP_TLS` | Optional | `true` (default, FTPS via `--ssl-reqd`) or `false` (plain FTP) |

> **Security:** Only the **encrypted** `.sql.gz.enc` archive is uploaded to FTP. Keep `FTP_TLS=true` (default) whenever your server supports FTPS so FTP credentials are encrypted in transit.

---

## 2. Test It Manually
1. Go to **GitHub → Actions → Daily Supabase Backup**.
2. Click **Run workflow → Run workflow**.
3. Wait ~1 minute for the green checkmark.
4. Click the run to confirm the artifact `vocnix-supabase-backup-<timestamp>` is listed (~KB/MB `.sql.gz.enc` + `.sha256`).

---

## 3. Decrypt & Restore a Backup

1. Download and unzip the artifact from **GitHub → Actions → Daily Supabase Backup → Artifacts**.
2. Verify integrity:
   ```bash
   shasum -a 256 -c vocnix_public_<STAMP>.sql.gz.enc.sha256
   ```
3. Decrypt and decompress:
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
     -in vocnix_public_<STAMP>.sql.gz.enc \
     -out vocnix_public_<STAMP>.sql.gz

   gunzip vocnix_public_<STAMP>.sql.gz
   ```
   *(Enter your `BACKUP_PASSPHRASE` when prompted.)*
4. Inspect the SQL file first if needed, then restore to a target Postgres database:
   ```bash
   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f vocnix_public_<STAMP>.sql
   ```
5. Delete the local decrypted `.sql` file immediately after restoring:
   ```bash
   rm -f vocnix_public_<STAMP>.sql
   ```

---

## What Is Backed Up
- **Included:** The entire `public` schema (schema + all rows): `organizations`, `plans`, `subscriptions`, `profiles`, `organization_members`, `events`, `event_languages`, `translation_rooms`, `translators`, `translator_assignments`, `translator_sessions`, `audience_sessions`, `usage_records`, `activity_logs`, `room_announcements`, `livekit_configs` (once migrated), etc.
- **Not included:** Supabase Storage binary files (org logo image files in `organization-logos` bucket) and internal `auth.*` tables.
