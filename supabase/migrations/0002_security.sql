-- Functions, triggers and Row Level Security
create function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from admin_roles where user_id = auth.uid()) $$;

create function can_access_conversation(cid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_admin() or exists (select 1 from conversations where id = cid and customer_id = auth.uid()) $$;

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, phone) values
    (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'phone',''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function sync_email() returns trigger language plpgsql security definer set search_path = public as
$$ begin update profiles set email = new.email where id = new.id; return new; end $$;
create trigger on_auth_user_email after update of email on auth.users for each row execute function sync_email();

create function touch_updated_at() returns trigger language plpgsql as
$$ begin new.updated_at := now(); return new; end $$;
create trigger t_profiles before update on profiles for each row execute function touch_updated_at();
create trigger t_products before update on products for each row execute function touch_updated_at();
create trigger t_orders before update on orders for each row execute function touch_updated_at();
create trigger t_settings before update on website_settings for each row execute function touch_updated_at();

-- New conversations: the database, not the browser, sets the counters.
create function init_conversation() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := 'open'; new.customer_unread := 0; new.admin_unread := 0;
  new.last_message_at := now(); new.created_at := now(); new.last_preview := null;
  return new;
end $$;
create trigger t_conv_init before insert on conversations for each row execute function init_conversation();
create function add_participant() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into conversation_participants values (new.id, new.customer_id, now()) on conflict do nothing;
  return new;
end $$;
create trigger t_conv_part after insert on conversations for each row execute function add_participant();

create function before_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.sender_id := auth.uid();
  new.from_admin := is_admin() and not exists
    (select 1 from conversations where id = new.conversation_id and customer_id = auth.uid());
  new.read_at := null; new.created_at := now();
  if not new.from_admin and (select data->>'messaging_enabled' from website_settings where id = 1) = 'false' then
    raise exception 'Messaging is currently paused.';
  end if;
  if not new.from_admin and (select count(*) from messages where sender_id = auth.uid()
       and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending messages too quickly. Please wait a moment.';
  end if;
  return new;
end $$;
create trigger t_msg_before before insert on messages for each row execute function before_message();
create function after_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update conversations set last_message_at = new.created_at,
    last_preview = case when new.body = '' then 'Picture' else left(new.body, 120) end,
    admin_unread = admin_unread + (case when new.from_admin then 0 else 1 end),
    customer_unread = customer_unread + (case when new.from_admin then 1 else 0 end),
    status = case when new.from_admin then status else 'open' end
  where id = new.conversation_id;
  insert into conversation_participants values (new.conversation_id, new.sender_id, now()) on conflict do nothing;
  return new;
end $$;
create trigger t_msg_after after insert on messages for each row execute function after_message();

create function mark_conversation_read(cid uuid) returns void language plpgsql security definer set search_path = public as $$
declare mine boolean;
begin
  if not can_access_conversation(cid) then raise exception 'Not allowed'; end if;
  select customer_id = auth.uid() into mine from conversations where id = cid;
  update messages set read_at = now() where conversation_id = cid and read_at is null and from_admin = mine;
  if mine then update conversations set customer_unread = 0 where id = cid;
  else update conversations set admin_unread = 0 where id = cid; end if;
end $$;

-- Orders are only created here so that prices and status cannot be forged.
create function place_order(contact jsonb, items jsonb) returns text language plpgsql security definer set search_path = public as $$
declare oid uuid; ref text; it jsonb; p products; q int; total numeric := 0; quote boolean := false; cur text; s jsonb;
begin
  select data into s from website_settings where id = 1;
  if coalesce(s->>'orders_enabled','true') = 'false' then raise exception 'Order requests are currently closed. Please contact us.'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 50 then raise exception 'Your cart is empty or too large.'; end if;
  if coalesce(trim(contact->>'full_name'),'') = '' or coalesce(contact->>'email','') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or coalesce(trim(contact->>'phone'),'') = '' or coalesce(trim(contact->>'country'),'') = '' then
    raise exception 'Please complete your name, email, phone and country.';
  end if;
  if length(contact::text) > 6000 then raise exception 'Details are too long.'; end if;
  if (select count(*) from orders where lower(email) = lower(contact->>'email') and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many requests. Please try again later or contact us.';
  end if;
  cur := coalesce(s->>'currency','USD');
  ref := 'SW-' || to_char(now(),'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into orders (reference,user_id,full_name,email,phone,country,address,instructions,currency)
    values (ref, auth.uid(), trim(contact->>'full_name'), lower(trim(contact->>'email')), trim(contact->>'phone'),
            trim(contact->>'country'), contact->>'address', contact->>'instructions', cur)
    returning id into oid;
  for it in select * from jsonb_array_elements(items) loop
    select * into p from products where id = (it->>'product_id')::uuid and status = 'published';
    if not found or p.availability = 'out_of_stock' then raise exception 'A product in your cart is no longer available.'; end if;
    q := (it->>'quantity')::int;
    insert into order_items (order_id,product_id,product_name,unit_price,quantity) values
      (oid, p.id, p.name,
       case when p.availability = 'enquiry' or p.currency <> cur then null else p.effective_price end, q);
    if p.availability = 'enquiry' or p.effective_price is null or p.currency <> cur then quote := true;
    else total := total + p.effective_price * q; end if;
  end loop;
  update orders set subtotal = total, has_quote_items = quote where id = oid;
  return ref;
end $$;

-- Guest tracking: needs both the reference and the email used.
create function track_order(ref text, mail text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('reference',o.reference,'status',o.status,'tracking_info',o.tracking_info,
    'created_at',o.created_at,'updated_at',o.updated_at,'currency',o.currency,'subtotal',o.subtotal,'has_quote_items',o.has_quote_items,
    'items',(select jsonb_agg(jsonb_build_object('product_name',product_name,'quantity',quantity,'unit_price',unit_price)) from order_items where order_id=o.id))
  from orders o where o.reference = upper(trim(ref)) and o.email = lower(trim(mail))
$$;

create function limit_enquiries() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.handled := false; new.created_at := now();
  if (select count(*) from contact_enquiries where lower(email)=lower(new.email) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Too many messages. Please try again later.';
  end if;
  return new;
end $$;
create trigger t_enquiry before insert on contact_enquiries for each row execute function limit_enquiries();

-- Enable RLS everywhere
do $$ declare t text; begin
  foreach t in array array['profiles','admin_roles','categories','brands','products','product_images','product_specifications',
    'wishlists','wishlist_items','carts','cart_items','orders','order_items','conversations','conversation_participants',
    'messages','message_attachments','posts','reviews','website_settings','homepage_sections','announcements','services','contact_enquiries']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy admin_all on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
-- Administrator list: read-only, even for administrators.
drop policy admin_all on admin_roles;
create policy read_own_role on admin_roles for select using (user_id = auth.uid());
-- Messages: admins can read all and send, but history is not editable from the app.
drop policy admin_all on messages;
create policy admin_read on messages for select using (is_admin());

create policy own_profile_read on profiles for select using (id = auth.uid());
create policy own_profile_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy public_read on categories for select using (published);
create policy public_read on brands for select using (published);
create policy public_read on products for select using (status = 'published');
create policy public_read on product_images for select using (exists (select 1 from products p where p.id = product_id and p.status='published'));
create policy public_read on product_specifications for select using (exists (select 1 from products p where p.id = product_id and p.status='published'));
create policy public_read on posts for select using (published and published_at <= now());
create policy public_read on website_settings for select using (true);
create policy public_read on homepage_sections for select using (published);
create policy public_read on announcements for select using (published);
create policy public_read on services for select using (published);
create policy public_read on reviews for select using (status = 'approved' or user_id = auth.uid());
create policy submit_review on reviews for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and featured = false);
create policy submit_enquiry on contact_enquiries for insert with check (true);

create policy own_wishlist on wishlists for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_wishlist_items on wishlist_items for all
  using (exists (select 1 from wishlists w where w.id = wishlist_id and w.user_id = auth.uid()))
  with check (exists (select 1 from wishlists w where w.id = wishlist_id and w.user_id = auth.uid()));
create policy own_cart on carts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_cart_items on cart_items for all
  using (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()));
create policy own_orders on orders for select using (user_id = auth.uid());
create policy own_order_items on order_items for select using (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));

create policy own_conv_read on conversations for select using (customer_id = auth.uid());
create policy own_conv_create on conversations for insert to authenticated with check (customer_id = auth.uid());
create policy own_participant on conversation_participants for select using (user_id = auth.uid());
create policy read_messages on messages for select using (can_access_conversation(conversation_id));
create policy send_message on messages for insert to authenticated
  with check (sender_id = auth.uid() and can_access_conversation(conversation_id));
create policy read_attachments on message_attachments for select using (can_access_conversation(conversation_id));
create policy add_attachment on message_attachments for insert to authenticated
  with check (can_access_conversation(conversation_id)
    and path like conversation_id::text || '/%'
    and exists (select 1 from messages m where m.id = message_id and m.conversation_id = message_attachments.conversation_id and m.sender_id = auth.uid()));

-- Customers may edit only their name and phone.
revoke update on profiles from anon, authenticated;
grant update (full_name, phone) on profiles to authenticated;

revoke execute on function place_order(jsonb,jsonb), track_order(text,text), mark_conversation_read(uuid) from public;
grant execute on function place_order(jsonb,jsonb), track_order(text,text) to anon, authenticated;
grant execute on function mark_conversation_read(uuid) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table messages, conversations, message_attachments;
  end if;
end $$;
