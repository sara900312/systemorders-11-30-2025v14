# Telegram Notifications System - Implementation Guide

## Overview

This guide explains the complete Telegram notification system that has been implemented for the order management platform. The system sends:

- **Admin Notifications**: When a new order is created
- **Store Notifications**: When an order is assigned to a store

## Files Created / Modified

### 1. Database Migration
- **File**: `supabase/migrations/add_telegram_columns.sql`
- **Changes**: Adds three new columns to the `stores` table:
  - `telegram_chat_id` (text): The Telegram chat ID for the store
  - `telegram_bot_token` (text, optional): Custom Telegram bot token for the store
  - `notifications_enabled` (boolean): Flag to enable/disable notifications

### 2. Edge Functions

#### 2.1 Send Admin Notify
- **File**: `supabase/functions/send-admin-notify/index.ts`
- **Purpose**: Sends Telegram notification to admin when a new order is created
- **Triggered By**: 
  - Order creation in `auto-assign-orders` edge function
  - Can be called directly via `supabase.functions.invoke('send-admin-notify')`
- **Required Environment Variables**:
  - `TELEGRAM_ADMIN_BOT_TOKEN`: The Telegram bot token for admin notifications
  - `TELEGRAM_ADMIN_CHAT_ID`: The chat ID where admin notifications are sent

#### 2.2 Notify Store Assign
- **File**: `supabase/functions/notify-store-assign/index.ts`
- **Purpose**: Sends Telegram notification to a store when an order is assigned to them
- **Triggered By**: 
  - Order assignment in `AdminDashboard.tsx` (handleAssignOrder function)
  - Can be called directly via `supabase.functions.invoke('notify-store-assign')`
- **Required Environment Variables**:
  - `TELEGRAM_STORE_BOT_TOKEN`: Fallback bot token (used if store doesn't have its own)
  - `SUPABASE_URL`: For database queries
  - `SUPABASE_SERVICE_ROLE_KEY`: For database access with admin privileges

### 3. Frontend Changes

#### 3.1 AdminDashboard.tsx
- **New State Variables**:
  - `newStoreTelegramChatId`: Stores Telegram chat ID during store creation
  - `newStoreTelegramBotToken`: Stores custom bot token during store creation

- **Modified Functions**:
  - `handleCreateStore()`: Updated to include Telegram fields in store creation
  - `handleAssignOrder()`: Now calls `notify-store-assign` edge function after assigning an order

- **New UI Elements**:
  - Telegram Chat ID input field in the store creation form
  - Telegram Bot Token input field (optional) in the store creation form
  - Form validation for Telegram Chat ID (must be numeric)

#### 3.2 Utility Functions
- **File**: `src/utils/telegramNotifications.ts`
- **Functions**:
  - `sendAdminTelegramNotification()`: Helper to send admin notifications
  - `sendStoreTelegramNotification()`: Helper to send store notifications

### 4. Environment Configuration
- **File**: `.env.example`
- **Required Variables**:
  ```
  TELEGRAM_ADMIN_BOT_TOKEN=YOUR_ADMIN_BOT_TOKEN_HERE
  TELEGRAM_ADMIN_CHAT_ID=YOUR_ADMIN_CHAT_ID_HERE
  TELEGRAM_STORE_BOT_TOKEN=YOUR_STORE_BOT_TOKEN_HERE
  ```

### 5. Edge Function Modifications
- **File**: `supabase/functions/auto-assign-orders/index.ts`
- **Changes**: Added admin Telegram notification call in the `createOrder()` function
- **Behavior**: When an order is created, it now sends both regular notifications and a Telegram notification to the admin

## Setup Instructions

### Step 1: Create Telegram Bots

1. **For Admin Bot**:
   - Open Telegram and search for `@BotFather`
   - Use `/newbot` command to create a new bot
   - Get the bot token (e.g., `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)
   - Create a group or private chat and get the chat ID (use [@getmyid_bot](https://t.me/getmyid_bot) to find it)

2. **For Store Bot** (optional per store):
   - Repeat the same process if you want a separate bot for store notifications
   - Alternatively, use the same bot token for all stores

### Step 2: Set Environment Variables

Update your Supabase Edge Functions environment variables:

1. Go to Supabase Dashboard → Functions → Configuration
2. Add the following environment variables:
   ```
   TELEGRAM_ADMIN_BOT_TOKEN = "your_admin_bot_token"
   TELEGRAM_ADMIN_CHAT_ID = "your_admin_chat_id"
   TELEGRAM_STORE_BOT_TOKEN = "your_store_bot_token_or_same_as_admin"
   SUPABASE_URL = "your_supabase_url"
   SUPABASE_SERVICE_ROLE_KEY = "your_service_role_key"
   ```

### Step 3: Run Database Migration

Execute the SQL migration to add columns to the stores table:

```sql
alter table public.stores
add column if not exists telegram_chat_id text;

alter table public.stores
add column if not exists telegram_bot_token text;

alter table public.stores
add column if not exists notifications_enabled boolean default true;
```

You can run this through:
- Supabase SQL Editor
- Direct PostgreSQL client
- Or use a migration tool

### Step 4: Update Stores with Telegram Settings

When creating a new store through the admin dashboard:
1. Enter the store name and password
2. Enter the store's Telegram Chat ID (required for notifications)
3. Optionally enter a custom Telegram Bot Token (leave blank to use default)
4. Click "Create Store"

### Step 5: Test the System

1. **Test Admin Notification**:
   - Create a new order (through whatever order creation mechanism you have)
   - Admin should receive a Telegram message with order details
   - Message includes: Order ID, Customer Name, Phone, Total Amount, Timestamp

2. **Test Store Notification**:
   - Assign an order to a store from the Admin Dashboard
   - The store should receive a Telegram message
   - Message includes: Order ID, Customer Name, Phone, Total Amount, Timestamp

## Message Formats

### Admin Notification
```
🆕 **طلب جديد!**

📋 **معرف الطلب:** [order_id]
👤 **اسم العميل:** [customer_name]
📞 **الهاتف:** [phone]
💰 **الإجمالي:** [total] ر.س

⏰ **التوقيت:** [timestamp]
```

### Store Notification
```
🎯 **تم تعيين طلب جديد!**

📋 **رقم الطلب:** [order_code]
👤 **اسم العميل:** [customer_name]
📞 **الهاتف:** [phone]
💰 **الإجمالي:** [total] ر.س

⏰ **التوقيت:** [timestamp]

✅ يرجى تأكيد استقبال الطلب أو رفضه في التطبيق
```

## API Endpoints

### Send Admin Notify Function
- **URL**: `POST /functions/v1/send-admin-notify`
- **Body**:
  ```json
  {
    "order_id": "uuid",
    "name": "Customer Name",
    "phone": "Phone Number",
    "total": 100.00
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "message": "Admin notification sent successfully",
    "message_id": "telegram_message_id"
  }
  ```

### Notify Store Assign Function
- **URL**: `POST /functions/v1/notify-store-assign`
- **Body**:
  ```json
  {
    "order_id": "uuid",
    "store_id": "uuid"
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "message": "Store notification sent successfully",
    "message_id": "telegram_message_id",
    "store_name": "Store Name"
  }
  ```

## Error Handling

The system includes comprehensive error handling:

- If a store doesn't have a `telegram_chat_id`, the notification will fail gracefully with a clear error message
- If the Telegram API is unreachable, the error is logged but doesn't prevent order creation/assignment
- Missing environment variables are detected and reported
- Invalid Telegram chat IDs or bot tokens result in appropriate error messages

## Disabling Notifications

To disable notifications for a specific store:
1. Set the `notifications_enabled` column to `false` for that store in the database
2. The store will no longer receive assignment notifications, but other operations will continue normally

## Database Schema

The enhanced `stores` table now includes:

| Column | Type | Default | Description |
|--------|------|---------|-------------|
| `id` | UUID | | Primary key |
| `name` | Text | | Store name |
| `password` | Text | | Store password (hashed) |
| `telegram_chat_id` | Text | NULL | Telegram chat ID for notifications |
| `telegram_bot_token` | Text | NULL | Optional custom bot token |
| `notifications_enabled` | Boolean | true | Enable/disable notifications |
| ... | ... | ... | Other columns |

## Security Considerations

1. **Bot Tokens**: Never commit bot tokens to the repository. Use Supabase environment variables exclusively.
2. **Chat IDs**: Store these securely in the database.
3. **Service Role Key**: Keep the service role key secret and only use it in edge functions.
4. **Verification**: Telegram messages include timestamps to prevent replay attacks.

## Troubleshooting

### Admin not receiving notifications
1. Verify `TELEGRAM_ADMIN_BOT_TOKEN` and `TELEGRAM_ADMIN_CHAT_ID` are correctly set
2. Check that the bot is a member of the admin's chat/group
3. Verify the chat ID is correct using [@getmyid_bot](https://t.me/getmyid_bot)

### Store not receiving notifications
1. Ensure `telegram_chat_id` is set for the store
2. Verify the bot is a member of the store's chat/group
3. Check that `notifications_enabled` is `true`
4. Verify `TELEGRAM_STORE_BOT_TOKEN` is correctly set (if not using custom token)

### Network errors
- Check internet connectivity
- Verify Supabase edge functions are deployed successfully
- Check that Telegram API is accessible (it may be blocked in some regions)

## Future Enhancements

Potential improvements to the system:
1. Add notification preferences per store (frequency, channels, etc.)
2. Implement notification history/logging
3. Add rich Telegram buttons for quick actions (Accept/Reject)
4. Support for multiple notification channels per store
5. Notification scheduling and throttling
6. Analytics and delivery reports

## Support

For issues or questions:
1. Check the Supabase logs for edge function errors
2. Verify all environment variables are set correctly
3. Ensure the database schema includes the new columns
4. Test the Telegram API directly using a tool like Postman
