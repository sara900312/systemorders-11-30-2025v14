import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface AdminNotificationPayload {
  order_id: string;
  name: string;
  phone: string;
  total: number;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get environment variables
    const TELEGRAM_ADMIN_BOT_TOKEN = Deno.env.get('TELEGRAM_ADMIN_BOT_TOKEN');
    const TELEGRAM_ADMIN_CHAT_ID = Deno.env.get('TELEGRAM_ADMIN_CHAT_ID');

    // Validate environment variables
    if (!TELEGRAM_ADMIN_BOT_TOKEN || !TELEGRAM_ADMIN_CHAT_ID) {
      console.error('❌ Missing environment variables:', {
        botToken: !!TELEGRAM_ADMIN_BOT_TOKEN,
        chatId: !!TELEGRAM_ADMIN_CHAT_ID,
      });

      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing Telegram configuration (TELEGRAM_ADMIN_BOT_TOKEN or TELEGRAM_ADMIN_CHAT_ID)',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Parse request body
    const payload: AdminNotificationPayload = await req.json();
    const { order_id, name, phone, total } = payload;

    // Validate payload
    if (!order_id || !name || !phone || total === undefined) {
      console.error('❌ Invalid payload:', payload);
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing required fields: order_id, name, phone, total',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Format message for Telegram
    const telegramMessage = `
🆕 <b>طلب جديد!</b>

📋 <b>معرف الطلب:</b> <code>${order_id.substring(0, 12)}</code>
👤 <b>اسم العميل:</b> ${escapeHtml(name)}
📞 <b>الهاتف:</b> <code>${phone}</code>
💰 <b>الإجمالي:</b> ${total.toLocaleString('ar-SA')} ر.س

⏰ <b>التوقيت:</b> ${new Date().toLocaleString('ar-SA')}
    `.trim();

    console.log('📨 Sending admin Telegram notification:', {
      order_id,
      customer: name,
      phone,
      total,
      chat_id: TELEGRAM_ADMIN_CHAT_ID.substring(0, 4) + '****',
    });

    // Send Telegram message
    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_ADMIN_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: TELEGRAM_ADMIN_CHAT_ID,
          text: telegramMessage,
          parse_mode: 'HTML',
        }),
      }
    );

    const telegramData = await telegramResponse.json();

    if (!telegramResponse.ok) {
      console.error('❌ Telegram API error:', telegramData);
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Failed to send Telegram message',
          details: telegramData,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        }
      );
    }

    console.log('✅ Admin notification sent successfully:', {
      message_id: telegramData.result?.message_id,
      order_id,
    });

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Admin notification sent successfully',
        message_id: telegramData.result?.message_id,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('❌ Error in send-admin-notify function:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});

// Helper function to escape HTML special characters
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, (char) => map[char] || char);
}
