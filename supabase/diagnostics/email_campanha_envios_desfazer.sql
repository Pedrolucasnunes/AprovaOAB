-- Desfaz a migration 20261207_email_campanha_envios.sql.
--
-- ATENÇÃO: a tabela é o único registro de quem já recebeu. Apagá-la no meio da
-- campanha faz a execução seguinte mandar de novo para todo mundo. Só rodar
-- depois de PASSE_VENDA_ATE (09/01/2027), ou se nada foi enviado:
--
--   SELECT count(*) FROM public.email_campanha_envios;

DROP TABLE IF EXISTS public.email_campanha_envios;
