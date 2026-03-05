-- Enable pg_cron extension for scheduled jobs
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;

-- Function to check for due programmed Dataproc requests and trigger them
CREATE OR REPLACE FUNCTION public.check_programmed_dataproc_requests()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  supabase_url TEXT := 'https://agtzwntgxpgkytslmosi.supabase.co';
BEGIN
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
        'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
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
        'scheduled_start', (rec.dataproc_payload->>'inicio_solicitado')
      )
    );
  END LOOP;
END;
$$;

-- Schedule the cron job to run every minute
SELECT cron.schedule(
  'check-dataproc-scheduled',
  '* * * * *',
  $$SELECT public.check_programmed_dataproc_requests()$$
);

-- Add comment for documentation
COMMENT ON FUNCTION public.check_programmed_dataproc_requests() IS 
'Runs every minute via pg_cron. Checks for DATAPROC requests with status programado_pendiente whose start time has arrived, then invokes the dataproc-hook edge function via pg_net.';