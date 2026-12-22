# Never Forget AI

"Remember Everything. Worry About Nothing."

See `ARCHITECTURE.md` for design. This repo contains **Phase 1 (foundation) and Phase 2 (smart features)**. Phases 3 to 5 are not implemented and the app does not pretend otherwise.

## What works in Phase 1
- Email sign-up, sign-in, password reset, sign out, data export, account deletion
- Home dashboard: time-based greeting, date, today / overdue / upcoming, category counts, completed, "What should I remember?" box
- Create, complete, snooze, reschedule, dismiss, delete reminders
- Recurring reminders: daily, weekly (weekdays, every N weeks), monthly (day of month, month-end safe), yearly
- Local notifications with Done / Snooze actions and one follow-up
- AI text and voice capture with confirmation and clarifying questions
- Light and dark themes, large type, rounded cards

## What works in Phase 2
- **Location reminders**: search a place, use your location or tap the map; arrive or leave triggers; radius 100-500 m; active days and time window; pause, resume, delete; saved places. Runs on the phone's native geofencing and a local cache, so it works offline and location is never uploaded. The assistant hands location requests to the place picker so the exact place is always confirmed.
- **Vehicles**: multiple vehicles, all fields from the brief, registration and inspection expiry reminders (30 days, 7 days, day of), manual mileage updates, service intervals by miles and/or months that you set yourself (none are assumed), heads-up distance, maintenance history.
- **Mileage reminders**: notify once when you are within the heads-up distance of the next due mileage, reset when you record the service.
- **Bills**: types from the brief, amounts, repeat schedules, 7/3/1 day reminders plus due day, mark paid, payment history, recurring bills roll forward. Never pays anything.
- **Documents**: expiry tracker with status, 6 months/3 months/30/7 day reminders, optional private file upload (PDF or image, 10 MB) with short-lived signed links.
- **Dashboard**: "Needs attention" list for bills, expiring documents and vehicle service.

## Improvements in this version
- **Edit screen** for every reminder (title, notes, date, all day, repeat, category, priority); generated reminders (bills, documents, vehicles) point you to the source instead.
- **Action menu** is now a proper sheet. The old alert menu showed only three options on Android.
- **Notification settings**: quiet hours (high priority bypasses), snooze choices, follow-up gap and count, silent mode.
- **Efficient scheduling**: only changed reminders are rescheduled and only the soonest 50 hold iOS notifications. Missed repeating reminders roll to their next occurrence after 24 hours.
- **Offline saving**: a reminder created offline still rings on time and uploads when you reconnect.
- **AI safety**: opt-in consent screen and Profile switch, per-plan daily limit (free 10, paid 200, override with `FREE_DAILY_LIMIT` / `PAID_DAILY_LIMIT`), `ALLOWED_ORIGIN` for the web build.
- **Account deletion** also removes uploaded files, and stops if file cleanup fails.
- **Background location** shows a plain-language disclosure before the system prompt.
- **Dashboard options** (show or hide sections), **English and Spanish** for tabs, Home, My Tasks and Profile, **bill currencies**, accessibility labels and 44 pt touch targets on shared controls.
- **Launch a smaller app** by setting `EXPO_PUBLIC_FEATURES=assistant,bills,documents` (any of assistant, places, vehicles, bills, documents).
- **Tests and CI**: more logic tests, SQL row-level-security tests (`supabase/tests/rls_test.sql`) and a GitHub Actions workflow.

## Not built yet
Family sharing, shopping lists, home maintenance, health routines, work schedules, calendar (Phase 3); AI assistant answering questions about your data, daily summaries, smart follow-up settings (Phase 4); subscriptions, admin dashboard, Apple/Google sign-in (Phase 5).

## Setup
Prerequisites: Node 20+, a Supabase project, an Anthropic API key, Xcode / Android Studio for device builds.

1. **Database**: in Supabase SQL editor (or `supabase db push`), run `0001_schema.sql`, `0002_phase2.sql` (private `documents` bucket) and `0003_hardening.sql` (AI consent and usage limits), in that order.
2. **Auth**: Supabase Dashboard > Authentication: enable Email. Set the site URL and redirect URLs.
3. **AI function**:
   ```
   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   supabase functions deploy parse-reminder
   supabase functions deploy delete-account
   ```
   `PARSE_MODEL` (optional secret) overrides the default model.
4. **App**:
   ```
   cd mobile
   cp .env.example .env        # fill in URL and anon key
   npm install
   npx expo install --fix      # aligns package versions with your Expo SDK
   # put Google Maps keys in app.json (ios.config.googleMapsApiKey, android.config.googleMaps.apiKey) for the interactive map
   npx expo prebuild
   npx expo run:ios            # or run:android   (development build: voice and notifications need it, not Expo Go)
   npm run web                 # responsive web
   ```
5. **Tests**: `npm test` (recurrence, mileage, geofence and schedule logic), run the RLS check against a throwaway database (`psql "$DATABASE_URL" -f supabase/tests/rls_test.sql`), then follow `TESTING.md`.
6. **Redeploy both functions** after pulling this version (`supabase functions deploy parse-reminder delete-account`). `delete-account` needs the service role key, which Supabase provides to functions automatically.

## Before store submission (checklist, partly outstanding)
- Privacy policy URL and App Store privacy labels (email, reminder text sent to the AI service)
- Disclose in-app that reminder text is sent to a third-party AI provider for parsing; add an opt-out
- Account deletion in-app (done), sign-in with Apple is required once Google sign-in is added
- Icons, splash, screenshots, store listings, EAS build profiles (`eas build`)
- Apple In-App Purchase / Google Play Billing arrive in Phase 5

## Deploy the web app on Vercel
The web build runs the same screens in a browser. It has no notifications, background location or voice (those are phone features); everything else works.
1. Put this repo on GitHub.
2. Vercel > Add New > Project > import the repo. Set **Root Directory** to `mobile`. The build settings come from `mobile/vercel.json`.
3. Environment Variables (Production and Preview): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Optional: `EXPO_PUBLIC_FEATURES`. Never add the Anthropic or service-role keys here.
4. Deploy. Then in Supabase > Authentication > URL Configuration, set the Site URL to your Vercel address and add it under Redirect URLs.
5. In Supabase, set the function secret `ALLOWED_ORIGIN` to the same address, then redeploy `parse-reminder`.
Supabase functions and the database are not hosted on Vercel.
