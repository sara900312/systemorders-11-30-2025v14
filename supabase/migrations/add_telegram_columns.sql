-- Add Telegram notification columns to stores table
alter table public.stores
add column if not exists telegram_chat_id text;

alter table public.stores
add column if not exists telegram_bot_token text;

alter table public.stores
add column if not exists notifications_enabled boolean default true;

-- Add comments for clarity
comment on column public.stores.telegram_chat_id is 'Telegram chat ID for receiving store notifications';
comment on column public.stores.telegram_bot_token is 'Optional custom Telegram bot token for the store (falls back to TELEGRAM_STORE_BOT_TOKEN env var if null)';
comment on column public.stores.notifications_enabled is 'Flag to enable/disable notifications for this store';
