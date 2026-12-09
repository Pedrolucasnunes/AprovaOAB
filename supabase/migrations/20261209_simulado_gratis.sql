-- Simulado grátis: um por conta, no plano Grátis.
--
-- `simulado_gratis_id` guarda o id do simulado grátis da pessoa. Existe porque
-- contar as linhas de `simulados` não serve: o aluno pode excluir o simulado e
-- gerar outro. Só o servidor escreve aqui (service role), como no resto de
-- `users`: a escrita do cliente em `users` já está revogada
-- (20261001_users_write_server_only.sql).
--
-- `text`, e sem chave estrangeira, de propósito: excluir o simulado não pode
-- devolver o grátis. A única devolução é a da rota de exclusão, quando o
-- simulado não tem nenhuma resposta (prova aberta e abandonada).
--
-- ANTES do deploy do código: o `/api/simulados/gerar` lê esta coluna para quem
-- está no plano Grátis. Para desfazer, depois de reverter o código:
--   supabase/diagnostics/simulado_gratis_desfazer.sql
-- Para devolver o simulado grátis a uma pessoa: UPDATE public.users SET
-- simulado_gratis_id = NULL WHERE id = '<id>';

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS simulado_gratis_id text;
