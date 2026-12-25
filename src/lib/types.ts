export type Availability = 'in_stock' | 'out_of_stock' | 'limited' | 'preorder' | 'enquiry'
export type Condition = 'new' | 'used' | 'refurbished'
export interface Category { id: string; parent_id: string | null; name: string; slug: string; description: string | null; image_url: string | null; spec_fields: string[]; position: number; featured: boolean; published: boolean }
export interface Brand { id: string; name: string; slug: string; logo_url: string | null; description: string | null; position: number; published: boolean; home_row: boolean }
export interface Product {
  id: string; name: string; slug: string; sku: string | null; brand_id: string | null; category_id: string | null; subcategory_id: string | null
  model: string | null; short_description: string | null; description: string | null
  regular_price: number | null; sale_price: number | null; currency: string; stock_quantity: number
  availability: Availability; condition: Condition; horsepower: number | null; model_year: number | null
  warranty_info: string | null; shipping_info: string | null; main_image_url: string | null
  is_featured: boolean; is_new_arrival: boolean; status: 'draft' | 'published' | 'archived'; created_at: string
  brand?: { name: string; slug: string } | null
}
export interface Conversation { id: string; customer_id: string; product_id: string | null; subject: string; status: 'open' | 'resolved'; customer_unread: number; admin_unread: number; last_preview: string | null; last_message_at: string
  customer?: { full_name: string; email: string; phone: string } | null; product?: { name: string; slug: string; main_image_url: string | null } | null }
export interface Message { id: string; conversation_id: string; sender_id: string; from_admin: boolean; body: string; read_at: string | null; created_at: string; message_attachments?: { id: string; path: string }[] }
export type Settings = Record<string, string>
