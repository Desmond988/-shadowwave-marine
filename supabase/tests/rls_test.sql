-- Security and workflow tests (local Postgres). Any failure stops the run.
\set ON_ERROR_STOP on
create function public.ok(cond boolean, label text) returns void language plpgsql as
$$ begin if cond is not true then raise exception 'FAIL: %', label; end if; raise notice 'PASS: %', label; end $$;
create function public.denied(q text, label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute q; get diagnostics n = row_count;
  exception when others then raise notice 'PASS: % (%)', label, sqlerrm; return; end;
  if n > 0 then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: % (no rows affected)', label;
end $$;

insert into auth.users (id,email) values
 ('00000000-0000-0000-0000-00000000000a','admin@test.local'),
 ('00000000-0000-0000-0000-00000000000b','bea@test.local'),
 ('00000000-0000-0000-0000-00000000000c','cal@test.local');
insert into admin_roles (user_id) values ('00000000-0000-0000-0000-00000000000a');
insert into products (name,slug,status,regular_price) values ('Hidden draft','hidden-draft','draft',10);

-- visitor
set role anon; set test.uid = '';
select ok((select count(*) from products) = 3, 'visitor sees only published products');
select ok((select count(*) from orders) = 0 and (select count(*) from profiles) = 0, 'visitor sees no orders or profiles');
select denied($q$insert into products(name,slug) values('x','x')$q$, 'visitor cannot create products');
select denied($q$update website_settings set data='{}'$q$, 'visitor cannot change settings');
select place_order('{"full_name":"Guest","email":"g@test.local","phone":"1","country":"CM"}',
  jsonb_build_array(jsonb_build_object('product_id',(select id from products where slug='sample-fish-finder'),'quantity',2),
                    jsonb_build_object('product_id',(select id from products where slug='sample-outboard-60'),'quantity',1))) as ref \gset
select ok((select (track_order(:'ref','g@test.local')->>'subtotal')::numeric) = 898, 'order total computed by the database from sale price');
select ok((select (track_order(:'ref','g@test.local')->>'has_quote_items')::boolean), 'enquiry item flagged for quotation');
select ok(track_order(:'ref','wrong@test.local') is null, 'tracking needs the matching email');
insert into contact_enquiries(name,email,message) values ('A','a@test.local','hi');
select ok((select count(*) from contact_enquiries) = 0, 'visitor can send but not read enquiries');

-- customer B
reset role; set role authenticated; set test.uid = '00000000-0000-0000-0000-00000000000b';
select denied($q$insert into admin_roles(user_id) values('00000000-0000-0000-0000-00000000000b')$q$, 'customer cannot make themselves admin');
insert into conversations (customer_id, subject) values ('00000000-0000-0000-0000-00000000000b','Engine') returning id as cid \gset
insert into messages (conversation_id, sender_id, body) values (:'cid','00000000-0000-0000-0000-00000000000b','Is it available?') returning id as mid \gset
select ok((select admin_unread from conversations where id=:'cid') = 1, 'admin unread count rises');
insert into message_attachments (message_id,conversation_id,path,mime,size) values (:'mid',:'cid', :'cid' || '/a.jpg','image/jpeg',100);
insert into storage.objects(bucket_id,name) values ('attachments', :'cid' || '/a.jpg');
select denied($q$insert into storage.objects(bucket_id,name) values('media','x.jpg')$q$, 'customer cannot upload business images');
select denied($q$insert into reviews(user_id,customer_name,rating,body,status) values('00000000-0000-0000-0000-00000000000b','B',5,'great one','approved')$q$, 'customer cannot self-approve a review');

select denied($q$update profiles set email='x@evil.test'$q$, 'customer cannot rewrite the email on file');

insert into reviews(user_id,customer_name,rating,body) values('00000000-0000-0000-0000-00000000000b','B',5,'Good service');
select ok((select count(*) from reviews where product_id is null and status='pending')=1, 'customer can submit a business review for approval');

-- customer C must see nothing of B's
set test.uid = '00000000-0000-0000-0000-00000000000c';
select ok((select count(*) from conversations)=0 and (select count(*) from messages)=0 and (select count(*) from message_attachments)=0, 'other customer cannot read the conversation');
select ok((select count(*) from reviews)=0, 'unapproved review is hidden from others');
select ok((select count(*) from storage.objects)=0, 'other customer cannot read the private picture');
select ok((select count(*) from profiles)=1, 'customer sees only own profile');
select denied(format($q$insert into messages(conversation_id,sender_id,body) values(%L,'00000000-0000-0000-0000-00000000000c','x')$q$, :'cid'), 'other customer cannot post into it');
select denied(format($q$select mark_conversation_read(%L)$q$, :'cid'), 'other customer cannot mark it read');

-- admin
set test.uid = '00000000-0000-0000-0000-00000000000a';
select ok((select count(*) from conversations)=1 and (select count(*) from products)=4, 'admin sees all');
insert into messages (conversation_id, sender_id, body) values (:'cid','00000000-0000-0000-0000-00000000000a','Yes');
select ok((select customer_unread from conversations where id=:'cid')=1, 'admin reply raises customer unread count');
select mark_conversation_read(:'cid');
select ok((select admin_unread from conversations where id=:'cid')=0, 'admin read clears admin count');
update conversations set status='resolved' where id=:'cid';
update orders set status='shipped', tracking_info='TRK1';
select ok((select count(*) from orders where status='shipped')=1, 'admin updates order status');
update website_settings set data = data || '{"whatsapp":"+10000000000","orders_enabled":"false"}';
select denied($q$delete from admin_roles$q$, 'admin list cannot be edited from the app');

set test.uid = '00000000-0000-0000-0000-00000000000b';
insert into messages (conversation_id, sender_id, body) values (:'cid','00000000-0000-0000-0000-00000000000b','Thanks');
select ok((select status from conversations where id=:'cid')='open', 'customer reply reopens a resolved conversation');
select denied($q$select place_order('{"full_name":"B","email":"bea@test.local","phone":"1","country":"CM"}', '[{"product_id":"00000000-0000-0000-0000-000000000000","quantity":1}]')$q$, 'closed ordering is enforced by the database');
set test.uid = '00000000-0000-0000-0000-00000000000a';
update website_settings set data = data || '{"messaging_enabled":"false"}';
set test.uid = '00000000-0000-0000-0000-00000000000b';
select denied(format($q$insert into messages(conversation_id,sender_id,body) values(%L,'00000000-0000-0000-0000-00000000000b','x')$q$, :'cid'), 'paused messaging is enforced by the database');
-- popularity and rating
set test.uid = '00000000-0000-0000-0000-00000000000a';
update orders set status='pending';
select ok((select popularity from products where slug='sample-fish-finder')=0, 'unaccepted orders do not count toward popularity');
update orders set status='confirmed';
select ok((select popularity from products where slug='sample-fish-finder')=2, 'accepted order raises popularity');
update orders set status='cancelled';
select ok((select popularity from products where slug='sample-fish-finder')=0, 'cancelled order is removed from popularity');
insert into reviews(product_id,customer_name,rating,body) select id,'T',4,'Test review' from products where slug='sample-fish-finder';
select ok((select rating_avg from products where slug='sample-fish-finder') is null, 'pending review does not change rating');
update reviews set status='approved' where customer_name='T';
select ok((select rating_avg from products where slug='sample-fish-finder')=4, 'approved review sets rating');
reset role;
