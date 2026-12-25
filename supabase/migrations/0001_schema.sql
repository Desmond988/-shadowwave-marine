-- ShadowWave Marine: core schema
create extension if not exists pg_trgm;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text not null default '', phone text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Rows here can only be added from the SQL editor (no insert policy exists).
create table admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);
create table categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references categories(id) on delete set null,
  name text not null, slug text not null unique, description text, image_url text,
  spec_fields text[] not null default '{}',
  position int not null default 0, featured boolean not null default true, published boolean not null default true,
  created_at timestamptz not null default now()
);
create table brands (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text not null unique, logo_url text, description text,
  position int not null default 0, published boolean not null default true,
  created_at timestamptz not null default now()
);
create table products (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text not null unique, sku text unique,
  brand_id uuid references brands(id) on delete set null,
  category_id uuid references categories(id) on delete set null,
  subcategory_id uuid references categories(id) on delete set null,
  model text, short_description text, description text,
  regular_price numeric(12,2) check (regular_price >= 0),
  sale_price numeric(12,2) check (sale_price >= 0),
  effective_price numeric(12,2) generated always as (coalesce(sale_price, regular_price)) stored,
  on_sale boolean generated always as (sale_price is not null) stored,
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  stock_quantity int not null default 0 check (stock_quantity >= 0),
  availability text not null default 'enquiry' check (availability in ('in_stock','out_of_stock','limited','preorder','enquiry')),
  condition text not null default 'new' check (condition in ('new','used','refurbished')),
  horsepower numeric(7,1) check (horsepower >= 0),
  model_year int check (model_year between 1900 and 2100),
  warranty_info text, shipping_info text, main_image_url text,
  is_featured boolean not null default false, is_new_arrival boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (sale_price is null or (regular_price is not null and sale_price < regular_price))
);
create index on products (status, created_at desc);
create index on products (category_id);
create index on products (brand_id);
create index on products (effective_price);
create index products_name_trgm on products using gin (name gin_trgm_ops);

create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  url text not null, position int not null default 0, created_at timestamptz not null default now()
);
create index on product_images (product_id);
create table product_specifications (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  label text not null, value text not null, position int not null default 0
);
create index on product_specifications (product_id);

create table wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table wishlist_items (
  wishlist_id uuid not null references wishlists(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wishlist_id, product_id)
);
create table carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create table cart_items (
  cart_id uuid not null references carts(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  quantity int not null check (quantity between 1 and 99),
  primary key (cart_id, product_id)
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null, email text not null, phone text not null, country text not null,
  address text, instructions text,
  status text not null default 'pending' check (status in
    ('pending','under_review','awaiting_payment','confirmed','processing','shipped','delivered','cancelled')),
  currency text not null, subtotal numeric(14,2) not null default 0,
  has_quote_items boolean not null default false,
  tracking_info text,
  -- reserved for a future payment provider; the app never writes 'paid'
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded')),
  payment_reference text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on orders (user_id);
create index on orders (created_at desc);
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name text not null, unit_price numeric(12,2), quantity int not null check (quantity between 1 and 99)
);
create index on order_items (order_id);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  subject text not null default 'General enquiry',
  status text not null default 'open' check (status in ('open','resolved')),
  customer_unread int not null default 0, admin_unread int not null default 0,
  last_preview text,
  last_message_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index on conversations (customer_id, last_message_at desc);
create index on conversations (last_message_at desc);
create table conversation_participants (
  conversation_id uuid not null references conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  from_admin boolean not null default false,
  body text not null default '' check (length(body) <= 4000),
  read_at timestamptz, created_at timestamptz not null default now()
);
create index on messages (conversation_id, created_at);
create table message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  path text not null, mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  size int not null check (size between 1 and 5242880)
);
create index on message_attachments (message_id);

create table posts (
  id uuid primary key default gen_random_uuid(),
  title text not null, description text, images text[] not null default '{}',
  product_id uuid references products(id) on delete set null,
  published_at timestamptz not null default now(), published boolean not null default false,
  featured boolean not null default false, created_at timestamptz not null default now()
);
create table reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  product_id uuid references products(id) on delete cascade,
  customer_name text not null check (length(customer_name) between 1 and 80),
  rating int not null check (rating between 1 and 5),
  body text not null check (length(body) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  featured boolean not null default false, created_at timestamptz not null default now()
);
create table website_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}', updated_at timestamptz not null default now()
);
create table homepage_sections (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('featured','categories','brands','new_arrivals','offers','services','about','reviews','support','posts','banner')),
  title text, body text, image_url text, link_label text, link_url text,
  position int not null default 0, published boolean not null default true
);
create table announcements (
  id uuid primary key default gen_random_uuid(),
  message text not null, link_url text, position int not null default 0,
  published boolean not null default true, created_at timestamptz not null default now()
);
create table services (
  id uuid primary key default gen_random_uuid(),
  title text not null, description text, image_url text, position int not null default 0,
  published boolean not null default true, created_at timestamptz not null default now()
);
create table contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (length(phone) <= 40),
  message text not null check (length(message) between 1 and 4000),
  handled boolean not null default false, created_at timestamptz not null default now()
);
