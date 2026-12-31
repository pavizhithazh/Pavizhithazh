# Pavizhithazh automatic audio generation

This scheduled GitHub Actions job generates missing MP3 files for published works.
Mithi Tiny inference runs locally on the Actions runner (CPU); the work text is
not sent to an external TTS inference API. Only the resulting MP3 is uploaded to
the existing Supabase `work-audio` bucket, and the matching `posts.audio_url`
field is updated.

## One-time repository secret

The repository owner must add the Supabase service-role key as an encrypted
GitHub Actions secret. Never put this key in source code, a workflow variable,
a browser page, or a chat message.

1. Open the Pavizhithazh GitHub repository.
2. Go to **Settings → Secrets and variables → Actions**.
3. Under **Repository secrets**, choose **New repository secret**.
4. Set the name to `SUPABASE_SECRET_KEY`.
5. In the Supabase project, open **Settings → API Keys** and copy the **Secret key** whose value begins with `sb_secret_`. If the project has not created a modern secret key, the legacy `service_role` key can be used instead.

The project URL is already configured in the workflow; no URL secret is needed.
Save the modern key in GitHub as `SUPABASE_SECRET_KEY`. For the legacy JWT, use `SUPABASE_SERVICE_ROLE_KEY`. The key is read only by the hosted runner and is not printed by the script. Modern `sb_secret_` keys are sent only in the `apikey` header; legacy JWT keys use the Bearer header.

## Operation

- The workflow runs every 30 minutes, and can also be run from **Actions →
  Pavizhithazh background audio generation → Run workflow**.
- It processes only published rows whose `audio_url` is empty.
- Completed rows are skipped on later runs. Object names are deterministic, so
  retrying a partially completed upload does not create duplicate MP3 objects.
- A failed item is logged and left without an `audio_url`; a later scheduled run
  retries it. Other works continue processing.
- New published works are picked up automatically by the next scheduled run.

The model is Mithi Tiny (Apache-2.0), Tamil voice `charvi`, 24 kHz mono source.
Category-specific pace is applied during MP3 encoding: poetry 0.88x, stories
0.94x, children's works 1.0x, and other categories 0.96x.
