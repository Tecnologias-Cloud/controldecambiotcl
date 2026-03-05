-- Update handle_new_user to set is_active = false by default (pending admin approval)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, is_active, can_be_approver)
  VALUES (
    new.id, 
    COALESCE(new.raw_user_meta_data ->> 'full_name', new.email),
    new.email,
    false,  -- Users start inactive, admin must enable them
    false
  );
  -- Assign default role as solicitante
  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'solicitante');
  RETURN new;
END;
$$;