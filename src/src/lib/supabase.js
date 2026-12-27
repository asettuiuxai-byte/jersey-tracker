import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey);

export async function uploadStageMedia(orderId, stageKey, file) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `orders/${orderId}/${stageKey}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from('JERSEY-MEDIA')
    .upload(path, file, { cacheControl: '3600', upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from('JERSEY-MEDIA').getPublicUrl(path);
  return {
    url: data.publicUrl,
    type: file.type.startsWith('video/') ? 'video' : 'image',
    name: safeName,
  };
}
