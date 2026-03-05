-- Allow users to delete their own rejected change requests
CREATE POLICY "Users can delete own rejected requests" 
ON public.change_requests 
FOR DELETE 
USING (requester_id = auth.uid() AND status = 'rechazada');