-- Migration 010: Add event-specific default translator password
-- Guarantees every event can require a password when translators access /translator/room/[token] anonymously.

ALTER TABLE events
ADD COLUMN IF NOT EXISTS translator_password TEXT;

COMMENT ON COLUMN events.translator_password IS 'Event-specific password required for anonymous access to translator broadcast links';
