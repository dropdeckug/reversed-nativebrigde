ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS signing_fingerprint text,
  ADD COLUMN IF NOT EXISTS keystore_id uuid,
  ADD COLUMN IF NOT EXISTS preferred_ai_model text DEFAULT 'google/gemini-3-flash-preview';