-- Update the function to use the correct setting for service_role_key
CREATE OR REPLACE FUNCTION public.check_programmed_dataproc_requests()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  supabase_url TEXT;
  service_key TEXT;
BEGIN
  -- Get the Supabase URL from settings
  supabase_url := 'https://agtzwntgxpgkytslmosi.supabase.co';
  
  -- Get service role key from Supabase vault/settings
  BEGIN
    service_key := current_setting('supabase.service_role_key', true);
  EXCEPTION WHEN OTHERS THEN
    service_key := NULL;
  END;

  -- Fallback: try alternate settings paths
  IF service_key IS NULL THEN
    BEGIN
      SELECT decrypted_secret INTO service_key 
      FROM vault.decrypted_secrets 
      WHERE name = 'service_role_key' 
      LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
      service_key := NULL;
    END;
  END IF;

  -- If still no key, use anon key as fallback (verify_jwt=false allows it)
  IF service_key IS NULL THEN
    service_key := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFndHp3bnRneHBna3l0c2xtb3NpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ5MzE2NTYsImV4cCI6MjA4MDUwNzY1Nn0.YufVPjtrfLESJqMcpjiIiiCyrwlwi2WienheiMouFC8';
  END IF;

  FOR rec IN
    SELECT id, dataproc_payload
    FROM change_requests
    WHERE tipo_solicitud = 'DATAPROC'
      AND status = 'aprobada'
      AND dataproc_payload IS NOT NULL
      AND (dataproc_payload->'dataproc_status'->>'estado') = 'programado_pendiente'
      AND (dataproc_payload->>'inicio_solicitado')::timestamptz <= now()
  LOOP
    -- Call the dataproc-hook edge function via pg_net
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/dataproc-hook',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key,
        'apikey', service_key
      ),
      body := jsonb_build_object('request_id', rec.id::text)
    );
    
    -- Log the scheduled trigger execution
    INSERT INTO audit_logs (action, entity_type, entity_id, details)
    VALUES (
      'dataproc_scheduled_trigger',
      'change_request',
      rec.id,
      jsonb_build_object(
        'triggered_at', now()::text,
        'scheduled_start', (rec.dataproc_payload->>'inicio_solicitado'),
        'auth_method', CASE WHEN service_key LIKE 'eyJ%' THEN 'anon_key' ELSE 'service_role_key' END
      )
    );
  END LOOP;
END;
$$;

COMMENT ON FUNCTION public.check_programmed_dataproc_requests() IS 
'Runs every minute via pg_cron. Checks for DATAPROC requests with status programado_pendiente whose start time has arrived, then invokes the dataproc-hook edge function via pg_net. Uses service_role_key from vault or falls back to anon_key.';