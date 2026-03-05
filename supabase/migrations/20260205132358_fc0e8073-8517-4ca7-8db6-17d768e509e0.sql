-- Enable the pg_net extension for HTTP calls from triggers
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Function to trigger dataproc hook when a DATAPROC request is approved for QA Chile
CREATE OR REPLACE FUNCTION public.trigger_dataproc_on_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payload_json JSONB;
  cluster_code TEXT;
  supabase_url TEXT;
  service_role_key TEXT;
BEGIN
  -- Only trigger on status change to 'aprobada'
  IF NEW.status = 'aprobada' AND (OLD.status IS NULL OR OLD.status != 'aprobada') THEN
    -- Check if it's a DATAPROC request
    IF NEW.tipo_solicitud = 'DATAPROC' THEN
      -- Check if it's QA Chile environment
      IF NEW.environment = 'QA Chile' THEN
        -- Get the cluster code from payload
        payload_json := NEW.dataproc_payload;
        cluster_code := payload_json->>'codigo_cluster';
        
        -- Only trigger for the specific QA Chile cluster
        IF cluster_code = 'qa_cl_ppp' THEN
          -- Get Supabase URL from environment (set in vault or as a constant)
          supabase_url := 'https://agtzwntgxpgkytslmosi.supabase.co';
          
          -- Make async HTTP request to the dataproc-hook edge function
          PERFORM net.http_post(
            url := supabase_url || '/functions/v1/dataproc-hook',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
            ),
            body := jsonb_build_object('request_id', NEW.id::text)
          );
          
          -- Log the trigger execution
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

-- Create trigger on change_requests table
DROP TRIGGER IF EXISTS trigger_dataproc_approval ON public.change_requests;

CREATE TRIGGER trigger_dataproc_approval
  AFTER UPDATE ON public.change_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_dataproc_on_approval();

-- Add comment for documentation
COMMENT ON FUNCTION public.trigger_dataproc_on_approval() IS 
'Automatically triggers the dataproc-hook edge function when a DATAPROC request for QA Chile is approved. Validates cluster code qa_cl_ppp before triggering.';