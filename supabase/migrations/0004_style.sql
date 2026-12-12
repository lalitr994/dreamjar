-- Picture/story style per dream. Existing dreams keep the original cute look.
alter table public.dreams add column if not exists style text not null default 'storybook';
alter table public.dreams alter column style set default 'cinematic';
alter table public.dreams drop constraint if exists dreams_style_check;
alter table public.dreams add constraint dreams_style_check check (style in ('cinematic', 'painterly', 'storybook'));

notify pgrst, 'reload schema';
