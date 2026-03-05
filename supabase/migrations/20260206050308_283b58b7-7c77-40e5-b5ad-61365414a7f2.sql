-- Fix trigger_dataproc_on_approval to use proper auth like the cron function
CREATE OR REPLACE FUNCTION public.trigger_dataproc_on_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payload_json JSONB;
  cluster_code TEXT;
  supabase_url TEXT;
  service_key TEXT;
BEGIN
  -- Only trigger on status change to 'aprobada'
  IF NEW.status = 'aprobada' AND (OLD.status IS NULL OR OLD.status != 'aprobada') THEN
    IF NEW.tipo_solicitud = 'DATAPROC' THEN
      IF NEW.environment = 'QA Chile' THEN
        payload_json := NEW.dataproc_payload;
        cluster_code := payload_json->>'codigo_cluster';
        
        IF cluster_code = 'qa_cl_ppp' THEN
          supabase_url := 'https://agtzwntgxpgkytslmosi.supabase.co';
          
          -- Get service role key with fallbacks
          BEGIN
            service_key := current_setting('supabase.service_role_key', true);
          EXCEPTION WHEN OTHERS THEN
            service_key := NULL;
          END;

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

          IF service_key IS NULL THEN
            service_key := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFndHp3bnRneHBna3l0c2xtb3NpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ5MzE2NTYsImV4cCI6MjA4MDUwNzY1Nn0.YufVPjtrfLESJqMcpjiIiiCyrwlwi2WienheiMouFC8';
          END IF;

          PERFORM net.http_post(
            url := supabase_url || '/functions/v1/dataproc-hook',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', 'Bearer ' || service_key,
              'apikey', service_key
            ),
            body := jsonb_build_object('request_id', NEW.id::text)
          );
          
          INSERT INTO audit_logs (action, entity_type, entity_id, details)
          VALUES (
            'dataproc_trigger_fired',
            'change_request',
            NEW.id,
            jsonb_build_object(
              'environment', NEW.environment,
              'cluster_code', cluster_code,
              'old_status', OLD.status,
              'new_status', NEW.status
            )
          );
        END IF;
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;