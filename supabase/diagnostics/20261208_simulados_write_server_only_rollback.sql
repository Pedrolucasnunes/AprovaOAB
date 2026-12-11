-- Rollback de 20261208_simulados_write_server_only.sql.
-- ORDEM: rode ISTO primeiro e só depois reverta o código. O código antigo grava
-- com o cliente do aluno e quebra sem estas permissões.
-- Definições copiadas de pg_policies antes da migration (08/12/2026).
BEGIN;

GRANT INSERT, UPDATE, DELETE
  ON public.simulados, public.simulado_attempts, public.simulado_respostas
  TO authenticated;

CREATE POLICY "simulados: insert proprio" ON public.simulados FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "simulados: update proprio" ON public.simulados FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "simulados: delete proprio" ON public.simulados FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "simulado_attempts: insert proprio" ON public.simulado_attempts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "simulado_attempts: update proprio" ON public.simulado_attempts FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "simulado_attempts: delete proprio" ON public.simulado_attempts FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "simulado_respostas: insert proprio" ON public.simulado_respostas FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.simulado_attempts sa WHERE sa.id = simulado_respostas.attempt_id AND sa.user_id = auth.uid()));
CREATE POLICY "simulado_respostas: update proprio" ON public.simulado_respostas FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.simulado_attempts sa WHERE sa.id = simulado_respostas.attempt_id AND sa.user_id = auth.uid()));

COMMIT;
