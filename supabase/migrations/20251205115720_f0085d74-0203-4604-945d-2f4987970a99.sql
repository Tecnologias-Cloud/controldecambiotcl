-- Enum for user roles
CREATE TYPE public.app_role AS ENUM ('admin', 'gestor', 'aprobador', 'solicitante');

-- Enum for change request status
CREATE TYPE public.change_request_status AS ENUM (
  'borrador', 
  'en_aprobacion', 
  'aprobada', 
  'rechazada', 
  'ejecutada_ok', 
  'ejecutada_error'
);

-- Enum for approval status
CREATE TYPE public.approval_status AS ENUM ('pendiente', 'aprobada', 'rechazada');

-- User profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  can_be_approver BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- User roles table (separate from profiles for security)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);

-- Projects table
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  git_repo_url TEXT,
  default_branch_qa TEXT DEFAULT 'qa',
  default_branch_prod TEXT DEFAULT 'main',
  jenkins_job_prod TEXT,
  jenkins_job_qa TEXT,
  default_environment TEXT DEFAULT 'Producción',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Project members (who can create requests for which projects)
CREATE TABLE public.project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  UNIQUE (project_id, user_id)
);

-- Change requests table
CREATE TABLE public.change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number SERIAL,
  project_id UUID REFERENCES public.projects(id) ON DELETE RESTRICT NOT NULL,
  requester_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- General data
  environment TEXT NOT NULL,
  version_tag TEXT NOT NULL,
  external_ticket_system TEXT,
  external_ticket_id TEXT,
  target_date DATE NOT NULL,
  
  -- Technical details
  git_repo_url TEXT,
  branch_source TEXT,
  branch_target TEXT,
  summary TEXT NOT NULL,
  description TEXT,
  
  -- Risk management
  risks_considerations TEXT,
  rollback_plan TEXT,
  qa_approved BOOLEAN DEFAULT false,
  qa_approved_by TEXT,
  qa_approved_date DATE,
  
  -- Status and deployment
  status change_request_status DEFAULT 'borrador',
  deployment_status TEXT,
  deployment_attempted_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Change request approvers (who needs to approve)
CREATE TABLE public.change_request_approvers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  change_request_id UUID REFERENCES public.change_requests(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  external_email TEXT,
  status approval_status DEFAULT 'pendiente',
  comment TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Audit log table
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_request_approvers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Function to check if user is admin
CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'admin')
$$;

-- Profiles policies
CREATE POLICY "Users can view all profiles" ON public.profiles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Admins can insert profiles" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins can update all profiles" ON public.profiles
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));

-- User roles policies
CREATE POLICY "Users can view own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

-- Projects policies
CREATE POLICY "Everyone can view active projects" ON public.projects
  FOR SELECT TO authenticated USING (is_active = true OR public.is_admin(auth.uid()));

CREATE POLICY "Admins can manage projects" ON public.projects
  FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

-- Project members policies
CREATE POLICY "View project members" ON public.project_members
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage project members" ON public.project_members
  FOR ALL TO authenticated USING (public.is_admin(auth.uid()));

-- Change requests policies
CREATE POLICY "View own or assigned change requests" ON public.change_requests
  FOR SELECT TO authenticated 
  USING (
    requester_id = auth.uid() 
    OR public.is_admin(auth.uid())
    OR public.has_role(auth.uid(), 'gestor')
    OR EXISTS (
      SELECT 1 FROM public.change_request_approvers 
      WHERE change_request_id = id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Create own change requests" ON public.change_requests
  FOR INSERT TO authenticated WITH CHECK (requester_id = auth.uid());

CREATE POLICY "Update own change requests" ON public.change_requests
  FOR UPDATE TO authenticated 
  USING (requester_id = auth.uid() OR public.is_admin(auth.uid()));

-- Change request approvers policies
CREATE POLICY "View approvers for accessible requests" ON public.change_request_approvers
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Manage approvers for own requests" ON public.change_request_approvers
  FOR INSERT TO authenticated 
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.change_requests 
      WHERE id = change_request_id AND requester_id = auth.uid()
    )
    OR public.is_admin(auth.uid())
  );

CREATE POLICY "Approvers can update their approval" ON public.change_request_approvers
  FOR UPDATE TO authenticated 
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- Audit logs policies
CREATE POLICY "View audit logs" ON public.audit_logs
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()) OR user_id = auth.uid());

CREATE POLICY "Insert audit logs" ON public.audit_logs
  FOR INSERT TO authenticated WITH CHECK (true);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_change_requests_updated_at
  BEFORE UPDATE ON public.change_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger to create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    new.id, 
    COALESCE(new.raw_user_meta_data ->> 'full_name', new.email),
    new.email
  );
  -- Assign default role as solicitante
  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'solicitante');
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Insert sample projects
INSERT INTO public.projects (name, code, git_repo_url, default_branch_qa, default_branch_prod, jenkins_job_prod, default_environment)
VALUES 
  ('Pecunpay', 'PECUNPAY', 'https://gitlab.com/company/pecunpay', 'qa', 'main', 'PECUNPAY-APIS-PROD-JP', 'Producción España'),
  ('Pecunpay 3DS', 'TRESDS', 'https://gitlab.com/company/pecunpay-3ds', 'qa', 'main', 'PECUNPAY-3DS-PROD', 'Producción España');