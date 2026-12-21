begin;
create schema social_ops;
revoke all on schema social_ops from public;
set local search_path = social_ops, pg_catalog;
create table social_posts (
 id uuid primary key default gen_random_uuid(),
 business_id text not null check(business_id in ('meal','lang')),
 platform text not null check(platform in ('instagram','youtube','threads','x')),
 account_id text not null,
 content text not null check(length(trim(content))>0),
 title text,
 media_url text check(media_url ~ '^[0-9a-f]{64}\.(png|jpg|mp4)$'),
 scheduled_at timestamptz not null,
 status text not null default 'draft' check(status in
 ('draft','approved','processing','scheduled','published','failed','unknown','cancelled')),
 external_post_id text,
 retry_count int not null default 0 check(retry_count between 0 and 3),
 last_error text,
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reserved_at timestamptz,
 check(account_id=case business_id when 'meal' then 'aktkondate' else 'aktlanguages' end),
 check(status!='published' or (published_at is not null and external_post_id is not null)),
 unique(platform,account_id,scheduled_at),
 unique(platform,account_id,external_post_id)
);
create unique index same_payload on social_posts(platform,account_id,md5(content),coalesce(media_url,'')) where status!='cancelled';
create table usage_events(metric text not null, amount bigint not null check(amount>=0), at timestamptz default now());
create index usage_window on usage_events(metric,at);
create table pauses(scope text primary key,reason text not null);
create table quota_snapshot(metric text primary key, used bigint not null check(used>=0), cap bigint not null check(cap>0), measured_at timestamptz not null);
alter table social_posts enable row level security;
alter table usage_events enable row level security;
alter table pauses enable row level security;
alter table quota_snapshot enable row level security;
create function touch() returns trigger language plpgsql as $$
begin
 if old.status in ('processing','scheduled','published','unknown','failed') and new.status in ('draft','approved') then
   raise exception 'reconciliation required';
 end if;
 if old.status!='draft' and (new.content,new.media_url,new.scheduled_at,new.account_id,new.platform,new.title)
 is distinct from (old.content,old.media_url,old.scheduled_at,old.account_id,old.platform,old.title) then
   raise exception 'immutable approved payload';
 end if;
 new.updated_at=now();
 return new;
end $$;
create trigger on_update before update on social_posts for each row execute function touch();
create view desk as
with days as (select (now() at time zone 'Asia/Tokyo')::date today),
items as (select *, (scheduled_at at time zone 'Asia/Tokyo')::date=today as today_slot from social_posts cross join days)
select business_id,
 count(*) filter(where today_slot and status not in ('draft','cancelled')) as planned,
 count(*) filter(where today_slot and reserved_at is not null and status!='cancelled') as reserved,
 count(*) filter(where status='published' and (published_at at time zone 'Asia/Tokyo')::date=today) as published,
 count(*) filter(where today_slot and status='failed') as failed,
 count(*) filter(where status='unknown') as unresolved,
 max(published_at) filter(where status='published') as last_success,
 min(scheduled_at) filter(where scheduled_at>now() and status in ('approved','scheduled')) as next_post,
 null::numeric as monthly_api_cost
from items group by business_id;
commit;
