import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface NotifyAllPayload {
  type: 'new_order' | 'assign';
  order_id: string;
  name?: string;
  phone?: string;
  total?: number;
  store_id?: string;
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
    const TELEGRAM_ADMIN_BOT_TOKEN = Deno.env.get('TELEGRAM_ADMIN_BOT_TOKEN');
    const TELEGRAM_ADMIN_CHAT_ID = Deno.env.get('TELEGRAM_ADMIN_CHAT_ID');
    const TELEGRAM_STORE_BOT_TOKEN = Deno.env.get('TELEGRAM_STORE_BOT_TOKEN');

    // Validate environment variables
    if (!TELEGRAM_ADMIN_BOT_TOKEN || !TELEGRAM_ADMIN_CHAT_ID) {
      console.error('❌ Missing admin Telegram configuration');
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

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      console.error('❌ Missing Supabase configuration');
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing Supabase configuration',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Parse request body
    const payload: NotifyAllPayload = await req.json();
    const { type, order_id, name, phone, total, store_id } = payload;

    // Validate payload
    if (!type || !order_id || !['new_order', 'assign'].includes(type)) {
      console.error('❌ Invalid payload:', payload);
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing or invalid required fields: type (new_order|assign), order_id',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    if (type === 'assign' && !store_id) {
      console.error('❌ Missing store_id for assign type');
      return new Response(
        JSON.stringify({
          success: false,
          error: 'store_id is required for assign type',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        }
      );
    }

    // Initialize Supabase client
    const supabaseClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Fetch order information if not provided
    let orderData = {
      order_id,
      name: name || 'غير محدد',
      phone: phone || '',
      total: total || 0,
      order_code: '',
    };

    const { data: dbOrder, error: orderError } = await supabaseClient
      .from('orders')
      .select('id, customer_name, customer_phone, total_amount, order_code')
      .eq('id', order_id)
      .single();

    if (!orderError && dbOrder) {
      orderData = {
        order_id: dbOrder.id,
        name: dbOrder.customer_name || name || 'غير محدد',
        phone: dbOrder.customer_phone || phone || '',
        total: dbOrder.total_amount || total || 0,
        order_code: dbOrder.order_code || '',
      };
    }

    const results: { admin?: boolean; store?: boolean; errors?: string[] } = {};
    const errors: string[] = [];

    // Always notify admin
    try {
      console.log('📨 Sending admin notification for type:', type);
      
      const adminMessage = type === 'new_order'
        ? buildAdminNewOrderMessage(orderData)
        : buildAdminAssignMessage(orderData);

      const adminTelegramResponse = await fetch(
        `https://api.telegram.org/bot${TELEGRAM_ADMIN_BOT_TOKEN}/sendMessage`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            chat_id: TELEGRAM_ADMIN_CHAT_ID,
            text: adminMessage,
            parse_mode: 'HTML',
          }),
        }
      );

      const adminTelegramData = await adminTelegramResponse.json();

      if (!adminTelegramResponse.ok) {
        console.error('❌ Failed to send admin notification:', adminTelegramData);
        errors.push('Failed to send admin notification');
        results.admin = false;
      } else {
        console.log('✅ Admin notification sent successfully');
        results.admin = true;
      }
    } catch (error) {
      console.error('❌ Error sending admin notification:', error);
      errors.push(`Admin notification error: ${error instanceof Error ? error.message : String(error)}`);
      results.admin = false;
    }

    // Notify assigned store if type is 'assign'
    if (type === 'assign' && store_id) {
      try {
        console.log('📨 Sending store notification for assigned store:', store_id);

        // Fetch store information
        const { data: storeData, error: storeError } = await supabaseClient
          .from('stores')
          .select('id, name, telegram_chat_id, telegram_bot_token, notifications_enabled')
          .eq('id', store_id)
          .single();

        if (storeError || !storeData) {
          console.error('❌ Failed to fetch store:', store_id, storeError);
          errors.push('Store not found');
          results.store = false;
        } else if (!storeData.notifications_enabled) {
          console.log('ℹ️ Notifications disabled for store:', store_id);
          results.store = true; // Don't treat as error
        } else if (!storeData.telegram_chat_id) {
          console.error('❌ Store missing telegram_chat_id:', store_id);
          errors.push('Store missing Telegram configuration');
          results.store = false;
        } else {
          const storeMessage = buildStoreAssignMessage(orderData);
          const botToken = storeData.telegram_bot_token || TELEGRAM_STORE_BOT_TOKEN;
          const chatId = storeData.telegram_chat_id;

          const storeTelegramResponse = await fetch(
            `https://api.telegram.org/bot${botToken}/sendMessage`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                chat_id: chatId,
                text: storeMessage,
                parse_mode: 'HTML',
              }),
            }
          );

          const storeTelegramData = await storeTelegramResponse.json();

          if (!storeTelegramResponse.ok) {
            console.error('❌ Failed to send store notification:', storeTelegramData);
            errors.push('Failed to send store notification');
            results.store = false;
          } else {
            console.log('✅ Store notification sent successfully to:', storeData.name);
            results.store = true;
          }
        }
      } catch (error) {
        console.error('❌ Error sending store notification:', error);
        errors.push(`Store notification error: ${error instanceof Error ? error.message : String(error)}`);
        results.store = false;
      }
    }

    // Return response
    const hasErrors = errors.length > 0 && (!results.admin);
    const statusCode = hasErrors ? 500 : 200;

    return new Response(
      JSON.stringify({
        success: results.admin === true,
        message: `Admin notification ${type === 'new_order' ? 'for new order' : 'and store notification'} processed`,
        results,
        errors: errors.length > 0 ? errors : undefined,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: statusCode,
      }
    );

  } catch (error) {
    console.error('❌ Error in notify-all function:', error);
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

// Helper functions to build formatted messages
function buildAdminNewOrderMessage(orderData: any): string {
  return `
🆕 <b>طلب جديد!</b>

📋 <b>معرف الطلب:</b> <code>${orderData.order_code || orderData.order_id.substring(0, 12)}</code>
👤 <b>اسم العميل:</b> ${escapeHtml(orderData.name)}
📞 <b>الهاتف:</b> <code>${orderData.phone || 'لم يتم تحديده'}</code>
💰 <b>الإجمالي:</b> ${(orderData.total || 0).toLocaleString('ar-SA')} ر.س

⏰ <b>التوقيت:</b> ${new Date().toLocaleString('ar-SA')}
  `.trim();
}

function buildAdminAssignMessage(orderData: any): string {
  return `
🔄 <b>تم تعيين طلب!</b>

📋 <b>معرف الطلب:</b> <code>${orderData.order_code || orderData.order_id.substring(0, 12)}</code>
👤 <b>اسم العميل:</b> ${escapeHtml(orderData.name)}
📞 <b>الهاتف:</b> <code>${orderData.phone || 'لم يتم تحديده'}</code>
💰 <b>الإجمالي:</b> ${(orderData.total || 0).toLocaleString('ar-SA')} ر.س

⏰ <b>التوقيت:</b> ${new Date().toLocaleString('ar-SA')}
  `.trim();
}

function buildStoreAssignMessage(orderData: any): string {
  return `
🎯 <b>تم تعيين طلب جديد!</b>

📋 <b>رقم الطلب:</b> <code>${orderData.order_code || orderData.order_id.substring(0, 12)}</code>
👤 <b>اسم العميل:</b> ${escapeHtml(orderData.name)}
📞 <b>الهاتف:</b> <code>${orderData.phone || 'لم يتم تحديده'}</code>
💰 <b>الإجمالي:</b> ${(orderData.total || 0).toLocaleString('ar-SA')} ر.س

⏰ <b>التوقيت:</b> ${new Date().toLocaleString('ar-SA')}

✅ يرجى تأكيد استقبال الطلب أو رفضه في التطبيق
  `.trim();
}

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
