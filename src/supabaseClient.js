import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://sxaacquyhukqetdqxlgm.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_bNNfsehM9AavbZjbJRqTkw_g1JTC5DU';

export const supabase = createClient(supabaseUrl, supabaseKey);
