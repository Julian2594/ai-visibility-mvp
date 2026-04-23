alter table public.prompt_library
  drop constraint if exists prompt_library_lifecycle_status_valid;

alter table public.prompt_library
  add constraint prompt_library_lifecycle_status_valid check (
    lifecycle_status in ('draft', 'approved', 'active', 'retired', 'archived')
  );
