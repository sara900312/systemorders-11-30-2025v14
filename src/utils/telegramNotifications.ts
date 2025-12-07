import { supabase } from '@/integrations/supabase/client';

/**
 * Send admin notification when a new order is created
 */
export const sendAdminTelegramNotification = async (orderData: {
  order_id: string;
  name: string;
  phone: string;
  total: number;
}) => {
  try {
    console.log('📨 Sending admin Telegram notification:', orderData);

    const response = await supabase.functions.invoke('notify-all', {
      body: {
        type: 'new_order',
        order_id: orderData.order_id,
        name: orderData.name,
        phone: orderData.phone,
        total: orderData.total,
      }
    });

    if (response.data?.success) {
      console.log('✅ Admin Telegram notification sent:', response.data);
      return { success: true, messageId: response.data.message_id };
    } else {
      console.warn('⚠️ Failed to send admin notification:', response.error || response.data?.error);
      return { success: false, error: response.error || response.data?.error };
    }
  } catch (error) {
    console.error('❌ Error sending admin Telegram notification:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
};

/**
 * Send store notification when an order is assigned
 */
export const sendStoreTelegramNotification = async (assignmentData: {
  order_id: string;
  store_id: string;
}) => {
  try {
    console.log('📨 Sending store Telegram notification:', assignmentData);

    const response = await supabase.functions.invoke('notify-all', {
      body: {
        type: 'assign',
        order_id: assignmentData.order_id,
        store_id: assignmentData.store_id,
      }
    });

    if (response.data?.success) {
      console.log('✅ Store Telegram notification sent:', response.data);
      return { success: true, messageId: response.data.message_id, storeName: response.data.store_name };
    } else {
      console.warn('⚠️ Failed to send store notification:', response.error || response.data?.error);
      return { success: false, error: response.error || response.data?.error };
    }
  } catch (error) {
    console.error('❌ Error sending store Telegram notification:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
};
