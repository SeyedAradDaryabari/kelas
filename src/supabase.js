
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://gmheobdxgvlrborebgoc.supabase.co'
const supabaseKey = 'sb_publishable_ttFuc_Bid0bEU1ukqByytA_xPcZdNrS'

export const supabase = createClient(supabaseUrl, supabaseKey)
