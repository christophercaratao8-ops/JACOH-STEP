-- =====================================================================
-- JACOH STEP — Staff/Owner Profile Photo Upload (Additive Migration)
-- =====================================================================

-- 1) Add nullable avatar_url column to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text;

-- 2) Create public-read 'avatars' bucket (2 MB limit, images only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- 3) Storage RLS policies (path must start with auth.uid() || '/')
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'avatars public read'
  ) THEN
    CREATE POLICY "avatars public read"
      ON storage.objects FOR SELECT
      TO public
      USING (bucket_id = 'avatars');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'avatars user upload own'
  ) THEN
    CREATE POLICY "avatars user upload own"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'avatars user update own'
  ) THEN
    CREATE POLICY "avatars user update own"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'avatars user delete own'
  ) THEN
    CREATE POLICY "avatars user delete own"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'avatars'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;

-- =====================================================================
-- ROLLBACK SQL (Do not run during migration — run manually only to revert)
-- =====================================================================
-- DROP POLICY IF EXISTS "avatars user delete own" ON storage.objects;
-- DROP POLICY IF EXISTS "avatars user update own" ON storage.objects;
-- DROP POLICY IF EXISTS "avatars user upload own" ON storage.objects;
-- DROP POLICY IF EXISTS "avatars public read" ON storage.objects;
-- DELETE FROM storage.objects WHERE bucket_id = 'avatars';
-- DELETE FROM storage.buckets WHERE id = 'avatars';
-- ALTER TABLE public.profiles DROP COLUMN IF EXISTS avatar_url;
