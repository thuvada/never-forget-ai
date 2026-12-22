# NEVER FORGET AI: Architecture

## Principles
1. **The reminder engine never depends on AI.** Reminders are saved to Postgres and scheduled as *local* OS notifications on the device. If the AI service is down, manual reminders still work and still fire.
2. **The AI proposes, the user confirms.** `parse-reminder` returns a draft. The app will not enable Save until a title and an explicit date exist, and unknown details are returned as questions in `missing`.
3. **One account, one engine.** Every module (vehicles, bills, documents...) will create rows in `reminders` and link to them, so the dashboard, calendar, notifications and AI all read one source.
4. **Secrets stay on the server.** The client holds only the Supabase URL and anon key. The LLM key and service-role key are Supabase secrets used by Edge Functions.
5. **RLS everywhere.** Every table has `user_id` and a policy `user_id = auth.uid()`. Plan changes and subscription rows can only be written by the service role.

## Layout
```
mobile/      Expo app (iOS, Android, web via react-native-web), expo-router
  app/(auth) login, sign up, password reset
  app/(tabs) Home, My Tasks, Add (center button), Places, Profile
  lib/       supabase client, reminders API, recurrence engine, notifications, AI client, theme
supabase/
  migrations/0001_schema.sql   all tables, RLS, signup trigger, default categories
  functions/parse-reminder     LLM with forced structured tool call, returns a draft only
  functions/delete-account     service-role account deletion
```

## Reminder lifecycle
create (manual or confirmed AI draft) -> row in `reminders` (+ `recurring_schedules`) -> local notification scheduled (due time, plus one follow-up) -> user taps Done / Snooze / Dismiss -> recurring reminders roll to the next occurrence with `nextAfter`, others become `completed`.
On every app foreground, `syncAll` re-schedules pending reminders so edits from other devices and OS-dropped notifications are restored.

## Time zones and DST
`due_at` is stored as `timestamptz`. Recurrence advances in the device's local wall-clock time, so a 9:00 daily reminder stays at 9:00 across DST changes. Covered by `lib/recurrence.test.ts`.

## Known platform limits (design decisions, not bugs)
- iOS allows about 64 pending local notifications per app. Phase 1 schedules at most two per reminder; before heavy use, Phase 4 will schedule only the nearest ~50 and top up on foreground and via background fetch.
- Android exact alarms need the user to allow "Alarms & reminders" on Android 12+.
- Web has no local notification scheduling; web push (service worker) is not in Phase 1.
- Voice input uses the OS speech recognizer (`expo-speech-recognition`); it needs a development build, not Expo Go.

## Roadmap mapping
Phase 2 adds tables already present in the schema: `locations`, `geofences`, `vehicles*`, `bills`, `documents*`. Phase 3 adds family policies (shared access beyond `user_id`). Phase 5 adds store receipt verification functions that write `subscriptions` and `profiles.plan`.

## Phase 2 design notes
- **Generated reminders carry `reminders.source_ref`** (`bill:<id>`, `doc:<id>`, `veh:<id>:registration`, `veh:<id>:svc:<id>`). Editing or deleting the source deletes and rebuilds exactly those reminders, so notifications never go stale.
- **Geofencing**: `lib/geo.ts` registers a background task at app start. The database is the source of truth; `syncGeofences()` writes a small local index (title, trigger, days, window) to AsyncStorage and registers up to 20 (iOS) or 90 (Android) nearest regions with the OS. The task reads only the local index, so firing works offline and never sends location anywhere. Rules live in pure functions (`geofence-rules.ts`) with tests.
- **Mileage reminders** are evaluated when mileage changes, not by polling. A reminder is created once per due mileage (`last_notified_for`).
- **Documents** are stored in a private bucket under `<user_id>/<document_id>/`; storage policies match the first folder to `auth.uid()`. Viewing uses 60-second signed URLs.
- **Limits**: OS-level geofence accuracy and delay vary (typically tens of seconds to minutes); iOS may need the app launched once after a reboot.

## Hardening notes
- **Scheduler**: `schedule-rules.ts` is pure. `notifications.ts` keeps a signature per reminder and `planSync` decides what to cancel and reschedule, so foreground syncs touch only what changed and respect the iOS pending-notification cap.
- **Offline**: `outbox.ts` queues new time reminders with a temporary local notification. On flush the temporary notification is cancelled and the real reminder schedules its own. Edits and deletes still require a connection.
- **AI guard order**: JWT, consent flag, usage counter (service role, `bump_ai_usage`), then the model call. The counter increments before the call so failures cannot be retried for free.
- **Account deletion** lists `<user_id>/…` in the documents bucket, removes files, then deletes the auth user (cascading all rows). If file removal fails, the user is not deleted.
- **Known limits**: edits and deletes are online only; last write wins across devices; only English and Spanish; Android notification sound is chosen in system settings per channel.
