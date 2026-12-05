-- 021_delivery_areas.sql
-- Makes the delivery check exact: each pincode can have a centre point and a radius, and a customer is
-- served when their real GPS position is inside that circle. The pincode the map reports is no longer
-- trusted (OpenStreetMap often guesses a neighbouring pincode). Safe to re-run. Needs 020_pincodes.sql first.
-- RUN THIS IN THE SUPABASE SQL EDITOR (git push does not change the database).

alter table public.service_pincodes
  add column if not exists lat double precision check (lat between -90 and 90),
  add column if not exists lng double precision check (lng between -180 and 180),
  add column if not exists radius_km numeric not null default 3 check (radius_km > 0 and radius_km <= 50);

-- One question for the app: "can this position order?"
--  - no pincodes at all                      -> yes (nothing is restricted)
--  - inside the circle of a switched-on area -> yes (exact, uses the GPS position)
--  - area with no centre yet                 -> matches by the pincode text, as before
--  - pincode unknown and some area has no centre -> yes (cannot tell, so do not block)
--  - otherwise                               -> no
drop function if exists public.pincode_serviceable(text);
create or replace function public.pincode_serviceable(p_pincode text default null, p_lat float8 default null, p_lng float8 default null)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  pin_ok boolean := coalesce(p_pincode ~ '^[1-9][0-9]{5}$', false);
begin
  if not exists (select 1 from service_pincodes) then return true; end if;
  if p_lat is not null and p_lng is not null and exists (
       select 1 from service_pincodes z
        where z.enabled and z.lat is not null and z.lng is not null
          and st_dwithin(st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
                         st_setsrid(st_makepoint(z.lng, z.lat), 4326)::geography, z.radius_km * 1000)) then
    return true;
  end if;
  if pin_ok and exists (select 1 from service_pincodes z where z.enabled and z.lat is null and z.pincode = p_pincode) then return true; end if;
  if not pin_ok and exists (select 1 from service_pincodes z where z.lat is null) then return true; end if;
  return false;
end $$;

-- Set or clear the centre and radius of an area (admin only). Both null clears the centre.
create or replace function public.admin_set_pincode_area(p_pincode text, p_lat float8, p_lng float8, p_radius numeric default 3)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(my_role(), '') <> 'admin' then raise exception 'Not allowed'; end if;
  if (p_lat is null) <> (p_lng is null) then raise exception 'Give both latitude and longitude.'; end if;
  if p_lat is not null and (p_lat not between -90 and 90 or p_lng not between -180 and 180) then raise exception 'That latitude or longitude is not valid.'; end if;
  if p_radius is null or p_radius <= 0 or p_radius > 50 then raise exception 'The radius must be between 0.1 and 50 km.'; end if;
  update service_pincodes set lat = p_lat, lng = p_lng, radius_km = p_radius where pincode = p_pincode;
  if not found then raise exception 'Pincode not found'; end if;
end $$;

grant execute on function public.pincode_serviceable(text, float8, float8) to anon, authenticated;
grant execute on function public.admin_set_pincode_area(text, float8, float8, numeric) to authenticated;
notify pgrst, 'reload schema';
