-- 006-translator-broadcast: tracks an in-progress pause so Resume can add
-- the elapsed pause duration to the running paused_seconds total.
alter table broadcast_sessions add column paused_at timestamptz;
