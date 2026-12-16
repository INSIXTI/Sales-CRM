-- Default dropdown values. Admins can add, rename or hide these from Settings.

insert into public.options (kind, label, sort_order) values
  ('city', 'Delhi', 10), ('city', 'Gurgaon', 20), ('city', 'Noida', 30), ('city', 'Faridabad', 40),
  ('city', 'Bangalore', 50), ('city', 'Mumbai', 60), ('city', 'Pune', 70), ('city', 'Hyderabad', 80),
  ('city', 'Chennai', 90), ('city', 'Kolkata', 100), ('city', 'Ahmedabad', 110), ('city', 'Surat', 120),
  ('city', 'Jaipur', 130), ('city', 'Indore', 140), ('city', 'Chandigarh', 150), ('city', 'Ludhiana', 160),
  ('city', 'Goa', 170), ('city', 'Guwahati', 180), ('city', 'Bhopal', 190), ('city', 'Nagpur', 200);

insert into public.options (kind, label, sort_order) values
  ('parent_company', 'Arvind Fashions', 10), ('parent_company', 'Aditya Birla Fashion', 20),
  ('parent_company', 'Titan', 30), ('parent_company', 'Myntra / Flipkart', 40),
  ('parent_company', 'Lifestyle', 50), ('parent_company', 'Snitch', 60);

insert into public.options (kind, label, sort_order) values
  ('category', 'Apparel', 10), ('category', 'Jewellery', 20), ('category', 'Innerwear', 30),
  ('category', 'Kids', 40), ('category', 'Athleisure', 50), ('category', 'Footwear', 60);

insert into public.options (kind, label, code, sort_order) values
  ('lead_source', 'Lusha', 'lusha', 10), ('lead_source', 'Apollo', 'apollo', 20),
  ('lead_source', 'Instagram', 'instagram', 30), ('lead_source', 'Referral', 'referral', 40),
  ('lead_source', 'Inbound', 'inbound', 50);

insert into public.options (kind, label, code, sort_order) values
  ('lost_reason', 'Made to order', 'made_to_order', 10),
  ('lost_reason', 'Too small', 'too_small', 20),
  ('lost_reason', 'Does its own delivery', 'own_delivery', 30),
  ('lost_reason', 'Sells only through a marketplace', 'marketplace_only', 40),
  ('lost_reason', 'Owned by a group', 'owned_by_group', 50),
  ('lost_reason', 'Not interested now', 'not_interested', 60),
  ('lost_reason', 'Ghosted', 'ghosted', 70);

insert into public.options (kind, label, code, sort_order) values
  ('segment', 'A · Top brands with big stores', 'A', 10),
  ('segment', 'B · High following + retail stores', 'B', 20),
  ('segment', 'C · Large IG presence, no retail outlets', 'C', 30),
  ('segment', 'D · Growing IG brands', 'D', 40),
  ('segment', 'E · IG following under 25K', 'E', 50);
