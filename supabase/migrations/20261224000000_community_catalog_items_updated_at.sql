begin;

alter table public.community_catalog_items
  add column if not exists updated_at timestamptz;

create or replace function public.touch_community_catalog_item_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

drop trigger if exists community_catalog_items_set_updated_at
  on public.community_catalog_items;

create trigger community_catalog_items_set_updated_at
before update on public.community_catalog_items
for each row
execute function public.touch_community_catalog_item_updated_at();

commit;
