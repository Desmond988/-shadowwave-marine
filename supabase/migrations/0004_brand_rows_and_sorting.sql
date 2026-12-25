-- Homepage product rows per brand, and sorting by popularity or rating.
alter table brands add column home_row boolean not null default false;
alter table homepage_sections drop constraint homepage_sections_kind_check;
alter table homepage_sections add constraint homepage_sections_kind_check check (kind in
  ('featured','categories','brands','brand_rows','new_arrivals','offers','services','about','reviews','support','posts','banner'));
insert into homepage_sections (kind, title, position) values ('brand_rows', 'Products by brand', 3);

alter table products add column popularity int not null default 0;
alter table products add column rating_avg numeric(3,2);

-- Updating these statistics must not make a product look recently edited.
drop trigger t_products on products;
create trigger t_products before update on products for each row
  when (old.popularity = new.popularity and old.rating_avg is not distinct from new.rating_avg)
  execute function touch_updated_at();

-- Popularity counts only units on orders the business has accepted, so unconfirmed requests cannot inflate it.
create function refresh_popularity(ids uuid[]) returns void language sql security definer set search_path = public as $$
  update products p set popularity = coalesce((select sum(i.quantity) from order_items i join orders o on o.id = i.order_id
    where i.product_id = p.id and o.status in ('confirmed','processing','shipped','delivered')), 0)
  where p.id = any(ids)
$$;
create function on_order_status() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform refresh_popularity(array(select product_id from order_items where order_id = new.id and product_id is not null));
  return null;
end $$;
create trigger t_order_popularity after update of status on orders for each row execute function on_order_status();
create function on_item_removed() returns trigger language plpgsql security definer set search_path = public as $$
begin perform refresh_popularity(array[old.product_id]); return null; end $$;
create trigger t_item_popularity after delete on order_items for each row execute function on_item_removed();

-- Average of approved reviews only.
create function on_review_change() returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
begin
  update products set rating_avg = (select avg(rating) from reviews where product_id = pid and status = 'approved') where id = pid;
  return null;
end $$;
create trigger t_review_rating after insert or update or delete on reviews for each row execute function on_review_change();

revoke execute on function refresh_popularity(uuid[]) from public, anon, authenticated;
