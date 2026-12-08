alter table users add column table_trial_successes smallint not null default 0
  check (table_trial_successes >= 0);

update users set table_trial_successes = 1 where table_trial_used_at is not null;
