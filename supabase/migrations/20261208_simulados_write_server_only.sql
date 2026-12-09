-- Aplicar SÓ DEPOIS do deploy do código que grava simulados pelo servidor.
-- Aplicada em produção em 08/12/2026.
-- Escrita nas tabelas de simulado passa a ser exclusiva da service role.
-- A leitura (policies de SELECT) não muda.
BEGIN;

DROP POLICY IF EXISTS "simulados: insert proprio" ON public.simulados;
DROP POLICY IF EXISTS "simulados: update proprio" ON public.simulados;
DROP POLICY IF EXISTS "simulados: delete proprio" ON public.simulados;
DROP POLICY IF EXISTS "simulado_attempts: insert proprio" ON public.simulado_attempts;
DROP POLICY IF EXISTS "simulado_attempts: update proprio" ON public.simulado_attempts;
DROP POLICY IF EXISTS "simulado_attempts: delete proprio" ON public.simulado_attempts;
DROP POLICY IF EXISTS "simulado_respostas: insert proprio" ON public.simulado_respostas;
DROP POLICY IF EXISTS "simulado_respostas: update proprio" ON public.simulado_respostas;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON public.simulados, public.simulado_attempts, public.simulado_respostas
  FROM anon, authenticated;

COMMIT;
