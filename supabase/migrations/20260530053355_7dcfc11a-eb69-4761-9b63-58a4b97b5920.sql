
-- Extend projects with Firebase-style identity fields
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS project_id_slug text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS region text DEFAULT 'us',
  ADD COLUMN IF NOT EXISTS secret_key_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS projects_project_id_slug_key
  ON public.projects(project_id_slug)
  WHERE project_id_slug IS NOT NULL;

-- project_configs
CREATE TABLE IF NOT EXISTS public.project_configs (
  project_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  database_url text,
  storage_bucket text,
  auth_providers jsonb NOT NULL DEFAULT '[]'::jsonb,
  env_vars jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_configs TO authenticated;
GRANT ALL ON public.project_configs TO service_role;
ALTER TABLE public.project_configs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own project configs" ON public.project_configs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own project configs" ON public.project_configs FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own project configs" ON public.project_configs FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own project configs" ON public.project_configs FOR DELETE USING (auth.uid() = user_id);
CREATE TRIGGER trg_project_configs_updated BEFORE UPDATE ON public.project_configs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- project_sources
CREATE TABLE IF NOT EXISTS public.project_sources (
  project_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('git','upload')),
  repo_url text,
  branch text,
  pat_encrypted text,
  clone_depth integer DEFAULT 1,
  upload_file_path text,
  build_command text,
  environment text DEFAULT 'development' CHECK (environment IN ('development','staging','production')),
  always_pull boolean NOT NULL DEFAULT false,
  last_synced_at timestamptz,
  scan_result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_sources TO authenticated;
GRANT ALL ON public.project_sources TO service_role;
ALTER TABLE public.project_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own project sources" ON public.project_sources FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own project sources" ON public.project_sources FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own project sources" ON public.project_sources FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own project sources" ON public.project_sources FOR DELETE USING (auth.uid() = user_id);
CREATE TRIGGER trg_project_sources_updated BEFORE UPDATE ON public.project_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- project_apps
CREATE TABLE IF NOT EXISTS public.project_apps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  user_id uuid NOT NULL,
  app_id_slug text NOT NULL,
  nickname text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('ios','android','web','desktop','flutter')),
  access_token_hash text,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, app_id_slug)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_apps TO authenticated;
GRANT ALL ON public.project_apps TO service_role;
ALTER TABLE public.project_apps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own project apps" ON public.project_apps FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own project apps" ON public.project_apps FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own project apps" ON public.project_apps FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own project apps" ON public.project_apps FOR DELETE USING (auth.uid() = user_id);
CREATE TRIGGER trg_project_apps_updated BEFORE UPDATE ON public.project_apps
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_project_apps_project_id ON public.project_apps(project_id);
