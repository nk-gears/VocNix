# Feature Specification: Daily Encrypted Supabase Backup (013)

**Status:** Implementing  
**Created:** 2026-12-26  
**Constitution Alignment:** Zero secrets or DB dumps committed to git, automated off-box backup for Supabase Free tier, verifiable restore workflow.

## 1. Problem Statement
VocNix runs on the Supabase Free tier, which does not include automated daily backups or Point-in-Time Recovery (PITR). If data is accidentally deleted or corrupted, there is no built-in rollback path.

## 2. Requirements
1. **Schedule & Manual Trigger:**
   - GitHub Actions workflow `.github/workflows/supabase-daily-backup.yml` runs daily at `16:30 UTC` (`22:00 IST` / `10:00 PM IST`) and supports manual `workflow_dispatch`.
   - Restricted to `github.repository == 'nk-gears/VocNix'`.
2. **True PostgreSQL Backup:**
   - Uses `pg_dump` (PGDG client v17, compatible with Supabase PG 15/16/17) against GitHub Secret `SUPABASE_DB_URL` (Session Pooler IPv4 connection string).
   - Dumps `--schema=public --no-owner --no-privileges --clean --if-exists`, compressed with `gzip -9`.
   - Verifies non-zero dump size before encrypting.
3. **Encryption & Storage:**
   - Encrypts compressed dump using `openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 -pass env:BACKUP_PASSPHRASE`.
   - Generates a SHA-256 checksum alongside the encrypted archive.
   - Uploads strictly as a GitHub Actions Artifact with `retention-days: 30` (never committed to git).
   - Optionally uploads the encrypted archive + checksum to an FTP/FTPS path via `curl --ftp-create-dirs` when `FTP_HOST`, `FTP_USER`, and `FTP_PASSWORD` secrets are configured (defaults to FTPS `--ssl-reqd` via `FTP_TLS=true`).
   - Always deletes plaintext temporary `.sql.gz` files.
4. **Documentation:**
   - `docs/BACKUP-AND-RESTORE.md` documents secret setup (including IPv4 Session Pooler note), manual testing, decryption, and restore commands.

## 3. Acceptance Criteria
- Workflow YAML parses cleanly with valid syntax.
- Unencrypted dumps and passphrases never appear in git or workflow logs.
- Clear step-by-step restore instructions provided.
