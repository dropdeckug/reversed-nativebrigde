-- ── plugin_secrets ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.plugin_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  plugin_id text NOT NULL,
  secret_key text NOT NULL,
  secret_value text,
  file_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, project_id, plugin_id, secret_key)
);

ALTER TABLE public.plugin_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own plugin secrets"
  ON public.plugin_secrets FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own plugin secrets"
  ON public.plugin_secrets FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own plugin secrets"
  ON public.plugin_secrets FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own plugin secrets"
  ON public.plugin_secrets FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_plugin_secrets_project ON public.plugin_secrets(project_id);
CREATE INDEX IF NOT EXISTS idx_plugin_secrets_user ON public.plugin_secrets(user_id);

CREATE TRIGGER update_plugin_secrets_updated_at
  BEFORE UPDATE ON public.plugin_secrets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── project_plugins ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.project_plugins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  plugin_id text NOT NULL,
  npm_package text,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, plugin_id)
);

ALTER TABLE public.project_plugins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own project plugins"
  ON public.project_plugins FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own project plugins"
  ON public.project_plugins FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own project plugins"
  ON public.project_plugins FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own project plugins"
  ON public.project_plugins FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_project_plugins_project ON public.project_plugins(project_id);
CREATE INDEX IF NOT EXISTS idx_project_plugins_user ON public.project_plugins(user_id);

CREATE TRIGGER update_project_plugins_updated_at
  BEFORE UPDATE ON public.project_plugins
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();