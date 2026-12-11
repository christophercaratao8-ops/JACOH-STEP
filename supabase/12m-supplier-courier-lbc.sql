begin;

update public.suppliers
   set usual_courier = 'LBC Express'
 where id = '121c87a5-1bbd-401b-a7a9-b261ad180189'::uuid
   and organization_id = '00000000-0000-4000-8000-000000000001'::uuid;

update public.suppliers
   set usual_courier = 'J&T Express'
 where id in (
   '23e220df-047a-4c50-b159-d9adc00c05fc'::uuid,
   '0c3b23c4-1df8-479f-ad66-dec23581ea3c'::uuid
 )
   and organization_id = '00000000-0000-4000-8000-000000000001'::uuid;

commit;
