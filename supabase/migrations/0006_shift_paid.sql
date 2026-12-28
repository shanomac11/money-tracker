-- Paid / not paid yet on each shift.
-- Run once in Supabase > SQL Editor.
--
-- This is a status you toggle ("has the money for this shift arrived?").
-- Account balances still come from payments (Log > Got paid), so marking a
-- shift paid never counts the money twice.

alter table shifts add column paid boolean not null default false;
