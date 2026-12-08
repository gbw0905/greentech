-- Publications (reports) managed from the admin portal instead of files in the code.
-- Covers and free previews live in the public "publication-media" bucket; full PDFs live in
-- the private "publication-files" bucket and are handed to signed-in readers through short
-- signed links. Only the server (service role) writes; admin access is checked against
-- ADMIN_EMAILS.

CREATE TABLE IF NOT EXISTS public.publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  kind text NOT NULL DEFAULT 'Report',
  report_number text,
  summary text,
  published_on date NOT NULL DEFAULT current_date,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  cover_path text NOT NULL,
  preview_path text NOT NULL,
  preview_pages integer CHECK (preview_pages IS NULL OR preview_pages > 0),
  file_path text NOT NULL,
  file_name text NOT NULL,
  created_by text NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.publications TO service_role;

-- Visitors can read published rows; drafts and every write stay with the service role.
ALTER TABLE public.publications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads published publications" ON public.publications;
CREATE POLICY "Anyone reads published publications"
  ON public.publications FOR SELECT
  TO anon, authenticated
  USING (is_published);

GRANT SELECT ON public.publications TO anon, authenticated;

CREATE INDEX IF NOT EXISTS publications_listing_idx
  ON public.publications (is_published, sort_order, published_on DESC);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('publication-media', 'publication-media', true, 26214400,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('publication-files', 'publication-files', false, 104857600,
    ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- No storage.objects policies: uploads go through signed upload links the server creates for
-- admins, public media is served by the public bucket, and full PDFs only through signed links.
