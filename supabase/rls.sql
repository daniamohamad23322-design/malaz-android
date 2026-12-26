-- عزل بيانات كل معلمة. شغّلي check.sql أولاً واحفظي نتيجته، وخذي نسخة احتياطية من الجدول.
-- لا يحذف ولا يعدّل أي بيانات. لم يُجرَّب على قاعدة بيانات فعلية.
begin;
alter table public.teacher_data enable row level security;
revoke all on public.teacher_data from anon;
drop policy if exists malaz_owner on public.teacher_data;
create policy malaz_owner on public.teacher_data for all to authenticated
  using (auth.uid()::text = user_id::text) with check (auth.uid()::text = user_id::text);
-- سياسة مقيِّدة: تمنع أي سياسة أخرى متساهلة من كشف صفوف الآخرين
drop policy if exists malaz_isolation on public.teacher_data;
create policy malaz_isolation on public.teacher_data as restrictive for all to public
  using (auth.uid()::text = user_id::text) with check (auth.uid()::text = user_id::text);
commit;
