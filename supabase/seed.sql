-- Starting content. Products marked SAMPLE are fictional: delete them before launch.
insert into website_settings (id, data) values (1, jsonb_build_object(
  'company_name','ShadowWave Marine',
  'tagline','Marine equipment for the open water',
  'currency','USD',
  'hero_title','Marine Equipment. Built for the Open Water.',
  'hero_text','Explore premium outboard motors, marine electronics and boating accessories with dedicated customer support.',
  'hero_btn1_label','Shop Marine Equipment','hero_btn1_url','/shop',
  'hero_btn2_label','Contact Our Team','hero_btn2_url','/contact',
  'orders_enabled','true','messaging_enabled','true',
  'footer_text','Outboard motors, marine electronics and boating accessories.'
)) on conflict (id) do nothing;

insert into categories (name, slug, position, spec_fields) values
 ('Outboard Motors','outboard-motors',1,array['Shaft length','Fuel system','Starting','Weight']),
 ('Marine Electronics','marine-electronics',2,array['Power supply','Waterproof rating']),
 ('Fish Finders','fish-finders',3,array['Screen size','Sonar frequency','Transducer']),
 ('GPS and Navigation','gps-and-navigation',4,array['Screen size','Charts included']),
 ('Boat Accessories','boat-accessories',5,array['Material','Dimensions']),
 ('Boat Seating','boat-seating',6,array['Material','Mounting']),
 ('Marine Parts','marine-parts',7,array['Part number','Compatibility']),
 ('Marine Equipment','marine-equipment',8,'{}');

insert into brands (name, slug, position) values ('Sample Brand','sample-brand',1);

insert into products (name,slug,sku,brand_id,category_id,short_description,description,regular_price,sale_price,availability,stock_quantity,horsepower,model_year,is_featured,is_new_arrival,status)
select v.name, v.slug, v.sku, b.id, c.id, v.short, 'Fictional sample listing used to preview the store layout. Delete before launch.',
  v.price, v.sale, v.av, v.stock, v.hp, v.yr, true, v.new, 'published'
from (values
 ('SAMPLE Outboard 60 HP','sample-outboard-60','SAMPLE-001','outboard-motors','Sample enquiry-only engine',null::numeric,null::numeric,'enquiry',0,60::numeric,2026,true),
 ('SAMPLE 7-inch Fish Finder','sample-fish-finder','SAMPLE-002','fish-finders','Sample discounted electronics item',499,449,'in_stock',5,null,null,true),
 ('SAMPLE Folding Boat Seat','sample-boat-seat','SAMPLE-003','boat-seating','Sample accessory',129,null,'limited',2,null,null,false)
) v(name,slug,sku,cat,short,price,sale,av,stock,hp,yr,new)
join categories c on c.slug = v.cat cross join brands b where b.slug = 'sample-brand';

insert into homepage_sections (kind, title, position, body) values
 ('categories','Shop by category',1,null),('featured','Featured products',2,null),('brands','Shop by brand',3,null),
 ('new_arrivals','New arrivals',4,null),('offers','Special offers',5,null),('services','Marine services',6,null),
 ('posts','News and updates',7,null),
 ('about','About ShadowWave Marine',8,'ShadowWave Marine supplies marine equipment and helps customers choose what suits their boat. Edit this text from the dashboard.'),
 ('reviews','Customer reviews',9,null),
 ('support','Need help choosing?',10,'Send us your boat details and what you need. We will confirm availability, shipping and price.');

insert into announcements (message, position) values
 ('Worldwide shipping enquiries available.',1),('Explore our latest marine equipment.',2),('Contact our marine specialists.',3);
