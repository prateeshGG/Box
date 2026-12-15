# Runbook: get the game on a phone

## 0. Play right now (no build)
The web build of the same engine and 100 levels is a single HTML page; open it in the phone browser.

## 1. Android APK from your phone (no computer, no Expo account)
1. Put this repo on GitHub (a private repo is fine).
2. In the repo: Settings > Secrets and variables > Actions. Optional secrets: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the game runs offline without them).
3. Actions tab > "Android APK (no Expo account needed)" > Run workflow. It runs build, typecheck, tests and validate first, then builds the APK (about 15 to 25 min).
4. Open the finished run > Artifacts > `blockgame-apk`, download on the phone, unzip, open the .apk, allow "install unknown apps". It is debug-key signed: for testing only, not for Play Store.

Status: this workflow was NOT run end to end (no Android SDK in the authoring environment). The Metro bundle (`expo export`) and `expo prebuild` were run and succeed; the Gradle step is untested.

## 2. iOS
Needs an Apple Developer account (paid) and EAS: set repo variable `ENABLE_EAS_STORE_BUILD=true` and secret `EXPO_TOKEN`; first run `eas init` and `eas credentials` once (interactive, needs a terminal; GitHub Codespaces works from a phone browser). Replace `REPLACE_WITH_EAS_PROJECT_ID` in `apps/mobile/app.json` and the bundle ids `com.example.blockgame`.

## 3. Environment keys (client, public only)
`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (see `apps/mobile/.env.example`). Never put the service-role key, RevenueCat secret or AdMob SSV secret in the app.

## 4. Backend (NOT ready to deploy)
`supabase/migrations/0001_initial_schema.sql` can be pushed (`supabase link --project-ref <ref>` then `supabase db push`). The Edge Function folders contain tested handler logic over an in-memory database simulation; they have no `Deno.serve` entry point or real database client yet, so `supabase functions deploy` would not give working endpoints. Live RLS isolation, RevenueCat sandbox and AdMob SSV tests have not been run.

## 5. Checks before any release
`npm ci && npm run build && npm run typecheck && npm run validate && npm test && npm audit --audit-level=high`
