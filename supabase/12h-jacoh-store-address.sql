begin;

update public.organizations
   set settings = jsonb_set(settings, '{address}', '"Bacolod City, Negros Occidental"'::jsonb)
 where id = '00000000-0000-4000-8000-000000000001'::uuid;

commit;
