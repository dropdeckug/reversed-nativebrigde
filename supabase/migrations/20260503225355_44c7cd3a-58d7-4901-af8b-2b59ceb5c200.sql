
CREATE TABLE public.appearance_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL UNIQUE,
  user_id uuid NOT NULL,
  icon_foreground_path text,
  icon_background_color text NOT NULL DEFAULT '#FFFFFF',
  icon_padding_pct numeric NOT NULL DEFAULT 15,
  icon_corner_radius_pct numeric NOT NULL DEFAULT 22,
  icon_letter_fallback text,
  status_bar_visible boolean NOT NULL DEFAULT true,
  status_bar_color text NOT NULL DEFAULT '#000000',
  status_bar_color_dark text NOT NULL DEFAULT '#000000',
  status_bar_style text NOT NULL DEFAULT 'light',
  splash_bg_color text NOT NULL DEFAULT '#FFFFFF',
  splash_bg_color_dark text NOT NULL DEFAULT '#000000',
  splash_image_path text,
  splash_duration_ms integer NOT NULL DEFAULT 3000,
  splash_resize_mode text NOT NULL DEFAULT 'contain',
  edge_to_edge_enabled boolean NOT NULL DEFAULT false,
  edge_to_edge_nav_color text NOT NULL DEFAULT '#00000000',
  default_theme text NOT NULL DEFAULT 'system',
  staged boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.appearance_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own appearance" ON public.appearance_configs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own appearance" ON public.appearance_configs FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own appearance" ON public.appearance_configs FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own appearance" ON public.appearance_configs FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER appearance_configs_updated
BEFORE UPDATE ON public.appearance_configs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO storage.buckets (id, name, public) VALUES ('appearance-assets', 'appearance-assets', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users read own appearance assets" ON storage.objects FOR SELECT
  USING (bucket_id = 'appearance-assets' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users upload own appearance assets" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'appearance-assets' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users update own appearance assets" ON storage.objects FOR UPDATE
  USING (bucket_id = 'appearance-assets' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users delete own appearance assets" ON storage.objects FOR DELETE
  USING (bucket_id = 'appearance-assets' AND auth.uid()::text = (storage.foldername(name))[1]);
