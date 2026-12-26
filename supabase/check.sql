-- فحص فقط (لا يغيّر شيئاً). شغّليه في Supabase ← SQL Editor.
-- 1) يجب أن تكون rowsecurity = true
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename = 'teacher_data';
-- 2) يجب أن تقيّد كل سياسة الوصول بـ auth.uid() = user_id (للقراءة والإضافة والتعديل)
select policyname, cmd, roles, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'teacher_data';
-- 3) يجب أن تحذف الدالة حساب صاحب الطلب فقط (auth.uid()) وألا تقبل معرّفاً من الخارج
select pg_get_functiondef(p.oid), p.proacl from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'delete_my_account';
