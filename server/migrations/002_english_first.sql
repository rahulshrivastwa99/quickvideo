-- The app opens in English. Hindi stays one tap away, and people who already chose keep their choice.
alter table users alter column lang set default 'en';
