-- Long dreams can have up to 6 pages.
alter table public.dream_pages drop constraint if exists dream_pages_page_no_check;
alter table public.dream_pages add constraint dream_pages_page_no_check check (page_no between 1 and 6);
