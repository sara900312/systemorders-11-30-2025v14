# 🚀 Telegram Notifications - Quick Reference

## Quick Setup (5 minutes)

### 1. Get Bot Tokens & Chat IDs
```bash
# In Telegram:
# 1. Message @BotFather
# 2. Type /newbot
# 3. Follow prompts → Get TOKEN
# 4. Message @getmyid_bot to get CHAT_ID
```

### 2. Set Supabase Environment Variables
```
TELEGRAM_ADMIN_BOT_TOKEN = "your_token"
TELEGRAM_ADMIN_CHAT_ID = "your_chat_id"
TELEGRAM_STORE_BOT_TOKEN = "store_token_or_same"
SUPABASE_SERVICE_ROLE_KEY = "your_key"
```

### 3. Run Database Migration
```sql
alter table public.stores
add column if not exists telegram_chat_id text;
alter table public.stores
add column if not exists telegram_bot_token text;
alter table public.stores
add column if not exists notifications_enabled boolean default true;
```

### 4. Done! ✅
- Admins now get Telegram notifications for new orders
- Stores get notifications when orders are assigned

---

## Files at a Glance

| File | Purpose | Key Function |
|------|---------|--------------|
| `supabase/functions/send-admin-notify/index.ts` | Admin notifications | Sends Telegram msg when order created |
| `supabase/functions/notify-store-assign/index.ts` | Store notifications | Sends Telegram msg when order assigned |
| `src/pages/AdminDashboard.tsx` | Admin UI | Added Telegram fields to store form |
| `src/utils/telegramNotifications.ts` | Helper functions | `sendAdminTelegramNotification()`, `sendStoreTelegramNotification()` |
| `supabase/migrations/add_telegram_columns.sql` | DB schema | Adds telegram_* columns to stores |

---

## API Reference

### Send Admin Notification
```typescript
import { sendAdminTelegramNotification } from '@/utils/telegramNotifications';

const result = await sendAdminTelegramNotification({
  order_id: "uuid",
  name: "Customer Name",
  phone: "0501234567",
  total: 100.00
});

if (result.success) {
  console.log('Message ID:', result.messageId);
}
```

### Send Store Notification
```typescript
import { sendStoreTelegramNotification } from '@/utils/telegramNotifications';

const result = await sendStoreTelegramNotification({
  order_id: "uuid",
  store_id: "uuid"
});

if (result.success) {
  console.log('Store:', result.storeName);
  console.log('Message ID:', result.messageId);
}
```

---

## Common Tasks

### Disable notifications for a store
```sql
UPDATE stores SET notifications_enabled = false WHERE id = 'store_id';
```

### Update store Telegram Chat ID
```sql
UPDATE stores 
SET telegram_chat_id = 'new_chat_id' 
WHERE id = 'store_id';
```

### Get all stores without Telegram configured
```sql
SELECT id, name FROM stores WHERE telegram_chat_id IS NULL;
```

### Test edge function
```bash
curl -X POST https://[PROJECT].supabase.co/functions/v1/send-admin-notify \
  -H "Authorization: Bearer [ANON_KEY]" \
  -H "Content-Type: application/json" \
  -d '{
    "order_id": "test-123",
    "name": "Test Customer",
    "phone": "0501234567",
    "total": 100
  }'
```

---

## Error Codes & Solutions

| Error | Solution |
|-------|----------|
| `Missing environment variables` | Set bot tokens in Supabase env vars |
| `Store does not have Telegram chat ID` | Update store with `telegram_chat_id` |
| `Invalid chat_id` | Verify chat ID is numeric/correct |
| `Telegram API error` | Check bot token is valid |
| `Notifications disabled for store` | Set `notifications_enabled = true` |

---

## Database Schema

```sql
-- Added columns to stores table:
telegram_chat_id text;           -- Telegram chat ID for notifications
telegram_bot_token text;         -- Optional custom bot token
notifications_enabled boolean default true;  -- Enable/disable flag
```

---

## Environment Variables

| Variable | Required | Example |
|----------|----------|---------|
| `TELEGRAM_ADMIN_BOT_TOKEN` | Yes | `123456789:ABCdefGHI...` |
| `TELEGRAM_ADMIN_CHAT_ID` | Yes | `987654321` |
| `TELEGRAM_STORE_BOT_TOKEN` | Yes* | `123456789:XYZabcdef...` |
| `SUPABASE_URL` | Yes | `https://xxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | `eyJhbG...` |

*Can reuse admin bot token if desired

---

## Message Templates

### Admin Message
```
🆕 طلب جديد!
📋 معرف الطلب: {order_id}
👤 اسم العميل: {name}
📞 الهاتف: {phone}
💰 الإجمالي: {total} ر.س
⏰ التوقيت: {timestamp}
```

### Store Message
```
🎯 تم تعيين طلب جديد!
📋 رقم الطلب: {order_code}
👤 اسم العميل: {customer_name}
📞 الهاتف: {customer_phone}
💰 الإجمالي: {total_amount} ر.س
⏰ التوقيت: {timestamp}
✅ يرجى تأكيد استقبال الطلب أو رفضه في التطبيق
```

---

## Testing Checklist

- [ ] Admin receives notification when order created
- [ ] Store receives notification when order assigned
- [ ] Store doesn't receive if `notifications_enabled = false`
- [ ] Store uses custom bot token if provided
- [ ] Error messages are logged if notification fails
- [ ] Order is still created if notification fails

---

## Monitoring

### Check function logs
```bash
# In Supabase Dashboard:
# Functions → send-admin-notify → Logs
# Functions → notify-store-assign → Logs
```

### Monitor telegram messages
- Look for "✅ Admin notification sent successfully"
- Look for "✅ Store Telegram notification sent"
- Check for "❌ Error" messages

---

## Future Enhancements

- [ ] Rich Telegram buttons for actions (Accept/Reject)
- [ ] Notification history in database
- [ ] Notification preferences UI
- [ ] Message templates customization
- [ ] Delivery status tracking
- [ ] Retry mechanism for failed messages

---

## Support

📖 Full documentation: `TELEGRAM_NOTIFICATIONS_SETUP.md`  
📊 Implementation details: `TELEGRAM_IMPLEMENTATION_SUMMARY.md`  
💬 Ask in issues or PRs for help

---

## Quick Links

- Telegram BotFather: https://t.me/botfather
- Get Chat ID: https://t.me/getmyid_bot
- Telegram Bot API Docs: https://core.telegram.org/bots/api
- Supabase Edge Functions: https://supabase.com/docs/guides/functions

---

Last updated: January 2025
