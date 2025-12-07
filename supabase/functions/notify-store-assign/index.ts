import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface StoreAssignmentPayload {
  order_id: string;
  store_id: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get environment variables
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const TELEGRAM_STORE_BOT_TOKEN = Deno.env.get('TELEGRAM_STORE_BOT_TOKEN');

    // Validate environment variables
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !TELEGRAM_STORE_BOT_TOKEN) {
      console.error('❌ Missing environment variables:', {
        supabaseUrl: !!SUPABASE_URL,
        serviceRoleKey: !!SUPABASE_SERVICE_ROLE_KEY,
        botToken: !!TELEGRAM_STORE_BOT_TOKEN,
      });

      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing Supabase or Telegram configuration',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Parse request body
    const payload: StoreAssignmentPayload = await req.json();
    const { order_id, store_id } = payload;

    // Validate payload
    if (!order_id || !store_id) {
      console.error('❌ Invalid payload:', payload);
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing required fields: order_id, store_id',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Initialize Supabase client
    const supabaseClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    console.log('🔍 Fetching store information:', { store_id });

    // Fetch store information
    const { data: storeData, error: storeError } = await supabaseClient
      .from('stores')
      .select('id, name, telegram_chat_id, telegram_bot_token, notifications_enabled')
      .eq('id', store_id)
      .single();

    if (storeError || !storeData) {
      console.error('❌ Failed to fetch store:', { store_id, error: storeError });
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Store not found or error fetching store',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404,
        }
      );
    }

    // Check if notifications are enabled for this store
    if (!storeData.notifications_enabled) {
      console.log('ℹ️ Notifications disabled for store:', { store_id, store_name: storeData.name });
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Notifications disabled for this store',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        }
      );
    }

    // Check if store has telegram_chat_id
    if (!storeData.telegram_chat_id) {
      console.error('❌ Store missing telegram_chat_id:', { store_id, store_name: storeData.name });
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Store does not have Telegram chat ID configured',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    console.log('🔍 Fetching order information:', { order_id });

    // Fetch order information
    const { data: orderData, error: orderError } = await supabaseClient
      .from('orders')
      .select('id, customer_name, customer_phone, total_amount, order_code')
      .eq('id', order_id)
      .single();

    if (orderError || !orderData) {
      console.error('❌ Failed to fetch order:', { order_id, error: orderError });
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Order not found or error fetching order',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404,
        }
      );
    }

    // Determine which bot token to use
    const botToken = storeData.telegram_bot_token || TELEGRAM_STORE_BOT_TOKEN;
    const chatId = storeData.telegram_chat_id;

    console.log('📨 Preparing to send store notification:', {
      store_id,
      store_name: storeData.name,
      order_id,
      using_custom_bot: !!storeData.telegram_bot_token,
    });

    // Format message for Telegram
    const telegramMessage = `
🎯 <b>تم تعيين طلب جديد!</b>

📋 <b>رقم الطلب:</b> <code>${orderData.order_code || orderData.id.substring(0, 12)}</code>
👤 <b>اسم العميل:</b> ${escapeHtml(orderData.customer_name || 'غير محدد')}
📞 <b>الهاتف:</b> <code>${orderData.customer_phone || 'لم يتم تحديده'}</code>
💰 <b>الإجمالي:</b> ${(orderData.total_amount || 0).toLocaleString('ar-SA')} ر.س

⏰ <b>التوقيت:</b> ${new Date().toLocaleString('ar-SA')}

✅ يرجى تأكيد استقبال الطلب أو رفضه في التطبيق
    `.trim();

    // Send Telegram message
    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: telegramMessage,
          parse_mode: 'HTML',
        }),
      }
    );

    const telegramData = await telegramResponse.json();

    if (!telegramResponse.ok) {
      console.error('❌ Telegram API error:', {
        store_name: storeData.name,
        error: telegramData,
      });
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Failed to send Telegram message to store',
          details: telegramData,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        }
      );
    }

    console.log('✅ Store notification sent successfully:', {
      store_id,
      store_name: storeData.name,
      message_id: telegramData.result?.message_id,
      order_id,
    });

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Store notification sent successfully',
        message_id: telegramData.result?.message_id,
        store_name: storeData.name,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (error) {
    console.error('❌ Error in notify-store-assign function:', error);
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
