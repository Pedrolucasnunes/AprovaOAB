-- TESTE da migration 20261203_passe_acesso_ate.sql, em produção, SEM gravar nada.
--
-- Tudo roda num único bloco, numa só transação, que termina com um ERRO DE
-- PROPÓSITO. A mensagem do erro é o resultado do teste, e o erro desfaz tudo:
-- a coluna nova, a função nova, o aluno fictício e as respostas dele. Rode o
-- arquivo inteiro de uma vez no SQL Editor.
--
-- Não toca em nenhum aluno real: o aluno do teste é criado aqui dentro, com id
-- aleatório e e-mail em domínio .invalid, e some no fim.
--
-- Resultado esperado, na mensagem do erro:
--   RESULTADO (tudo desfeito): free=bloqueado | passe_valido=liberado |
--   passe_vencido=bloqueado | pro=liberado | diagnostico=liberado
--
-- Se a mensagem começar com "PARE:", uma trava pegou algo antes de qualquer
-- teste; nada foi alterado. Me mande a mensagem.
--
-- O ALTER TABLE trava `users` por instantes: rode num horário de pouco uso.

DO $teste$
DECLARE
  v_def text := pg_get_functiondef('public.enforce_free_daily_limit'::regproc);
  v_outros text;
  v_aluno uuid := gen_random_uuid();
  v_questao uuid;
  v_limite int;
  v_resultado text := '';
  v_r text;
BEGIN
  -- Trava 1: a função em produção tem que ser a da migration 20260728, que é a
  -- base desta mudança.
  IF v_def NOT LIKE '%freeDailyLimit%'
     OR v_def NOT LIKE '%IS DISTINCT FROM ''free''%'
     OR v_def NOT LIKE '%pg_advisory_xact_lock%' THEN
    RAISE EXCEPTION 'PARE: a enforce_free_daily_limit em produção não é a da migration 20260728. Nada foi testado.';
  END IF;

  -- Trava 2: nenhum outro gatilho pode disparar nos INSERT do teste. Um gatilho
  -- que chamasse algo fora do banco não seria desfeito pelo erro final.
  SELECT string_agg(c.relname || '.' || t.tgname, ', ') INTO v_outros
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE NOT t.tgisinternal
     AND n.nspname = 'public'
     AND ((c.relname = 'question_attempts' AND t.tgname <> 'enforce_free_daily_limit_trg')
          OR c.relname = 'users');
  IF v_outros IS NOT NULL THEN
    RAISE EXCEPTION 'PARE: o teste dispararia outros gatilhos (%). Nada foi testado.', v_outros;
  END IF;

  -- ===== MIGRATION-INÍCIO: cópia exata de 20261203_passe_acesso_ate.sql =====
  ALTER TABLE public.users ADD COLUMN IF NOT EXISTS acesso_ate timestamptz;

  COMMENT ON COLUMN public.users.acesso_ate IS
    'Passe: acesso pago até este instante, sem assinatura. Só o webhook da Stripe grava.';

  CREATE OR REPLACE FUNCTION public.enforce_free_daily_limit()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
  AS $fn$
DECLARE
  v_plano text;
  v_acesso_ate timestamptz;
  v_count int;
  v_limit int;
  v_inicio_dia_br timestamptz;
BEGIN
  IF NEW.is_diagnostic THEN
    RETURN NEW;
  END IF;

  SELECT plano, acesso_ate INTO v_plano, v_acesso_ate FROM public.users WHERE id = NEW.user_id;

  -- Assinatura paga, ou Passe dentro do prazo: sem teto. acesso_ate NULL não
  -- libera (a comparação dá NULL, e o IF trata NULL como falso).
  IF v_plano IS DISTINCT FROM 'free' OR v_acesso_ate > NOW() THEN
    RETURN NEW;
  END IF;

  -- Config ausente, malformada ou <= 0 cai no padrão de 10. O limite nunca
  -- pode virar 0 ou NULL por erro de digitação no JSON: isso barraria todo
  -- usuário free da plataforma.
  SELECT (value->>'freeDailyLimit')::int INTO v_limit
    FROM public.app_config WHERE key = 'limites';

  IF v_limit IS NULL OR v_limit <= 0 THEN
    v_limit := 10;
  END IF;

  -- Serializa por user_id na duração da transação. hashtext retorna int4;
  -- cast pra bigint pra casar com a assinatura pg_advisory_xact_lock(bigint).
  PERFORM pg_advisory_xact_lock(hashtext(NEW.user_id::text)::bigint);

  v_inicio_dia_br := date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';

  SELECT COUNT(*) INTO v_count
  FROM public.question_attempts
  WHERE user_id = NEW.user_id
    AND is_diagnostic = false
    AND created_at >= v_inicio_dia_br;

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'free_daily_limit_exceeded' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$fn$;
  -- ===== MIGRATION-FIM =====

  -- O aluno fictício, no grátis, com o dia já no teto.
  SELECT id INTO v_questao FROM public.questions LIMIT 1;
  SELECT (value->>'freeDailyLimit')::int INTO v_limite FROM public.app_config WHERE key = 'limites';
  IF v_limite IS NULL OR v_limite <= 0 THEN
    v_limite := 10;
  END IF;

  INSERT INTO public.users (id, email, nome, plano)
  VALUES (v_aluno, 'teste-rollback@aprovaoab.invalid', 'Teste rollback', 'free');
  FOR i IN 1..v_limite LOOP
    INSERT INTO public.question_attempts (user_id, question_id, is_diagnostic)
    VALUES (v_aluno, v_questao, false);
  END LOOP;

  -- 1. Grátis no teto: bloqueia.
  BEGIN
    INSERT INTO public.question_attempts (user_id, question_id, is_diagnostic) VALUES (v_aluno, v_questao, false);
    v_r := 'liberado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'free_daily_limit_exceeded' THEN RAISE; END IF;
    v_r := 'bloqueado';
  END;
  v_resultado := 'free=' || v_r;

  -- 2. Passe válido, com o fim real do Passe 48º: libera.
  UPDATE public.users SET acesso_ate = '2027-01-31 23:59:59-03' WHERE id = v_aluno;
  BEGIN
    INSERT INTO public.question_attempts (user_id, question_id, is_diagnostic) VALUES (v_aluno, v_questao, false);
    v_r := 'liberado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'free_daily_limit_exceeded' THEN RAISE; END IF;
    v_r := 'bloqueado';
  END;
  v_resultado := v_resultado || ' | passe_valido=' || v_r;

  -- 3. Passe vencido há um minuto: bloqueia.
  UPDATE public.users SET acesso_ate = NOW() - interval '1 minute' WHERE id = v_aluno;
  BEGIN
    INSERT INTO public.question_attempts (user_id, question_id, is_diagnostic) VALUES (v_aluno, v_questao, false);
    v_r := 'liberado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'free_daily_limit_exceeded' THEN RAISE; END IF;
    v_r := 'bloqueado';
  END;
  v_resultado := v_resultado || ' | passe_vencido=' || v_r;

  -- 4. Assinante Pro, sem Passe: libera, como sempre.
  UPDATE public.users SET plano = 'pro', acesso_ate = NULL WHERE id = v_aluno;
  BEGIN
    INSERT INTO public.question_attempts (user_id, question_id, is_diagnostic) VALUES (v_aluno, v_questao, false);
    v_r := 'liberado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'free_daily_limit_exceeded' THEN RAISE; END IF;
    v_r := 'bloqueado';
  END;
  v_resultado := v_resultado || ' | pro=' || v_r;

  -- 5. Diagnóstico de quem está no grátis e no teto: libera, como sempre.
  UPDATE public.users SET plano = 'free' WHERE id = v_aluno;
  BEGIN
    INSERT INTO public.question_attempts (user_id, question_id, is_diagnostic) VALUES (v_aluno, v_questao, true);
    v_r := 'liberado';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'free_daily_limit_exceeded' THEN RAISE; END IF;
    v_r := 'bloqueado';
  END;
  v_resultado := v_resultado || ' | diagnostico=' || v_r;

  -- O erro que desfaz tudo e mostra o resultado.
  RAISE EXCEPTION 'RESULTADO (tudo desfeito): %', v_resultado;
END
$teste$;
