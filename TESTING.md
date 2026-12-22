# Testing

## Automated
`cd mobile && npm test` runs recurrence tests (DST, month-end clamping, leap day, weekday sets, every-other-week, end date, skipping missed occurrences), mileage tests (due mileage, heads-up window, notify once, intervals never assumed, month math) and geofence rule tests (arrive vs leave, active days, overnight windows, cooldown, nearest-region selection). plus schedule tests (quiet hours including overnight windows, follow-ups, high priority bypass, snooze, the notification cap and change detection). Run it under several time zones:
```
for tz in America/New_York Asia/Colombo Pacific/Auckland; do TZ=$tz npm test; done
```
Status: passing in those three zones when this was written.

## Manual checklist (run on a real iOS and Android device)
| Area | Steps | Expected |
|---|---|---|
| Sign-up/login | Create account, confirm email, sign in, reset password | Works; wrong password shows an error |
| Reminder basics | Add, edit time, complete, snooze 15 min, dismiss, delete | List and dashboard update; no stale notification fires |
| Notification fires | Add reminder 2 min ahead, lock phone | Notification arrives; Done and Snooze buttons work |
| Permission denied | Deny notifications, add reminder | Saves; Profile shows "Off · tap to enable" |
| Reboot | Add reminder, restart device, wait | Fires (OS keeps local notifications); open app to re-sync |
| Offline | Airplane mode, wait for an existing reminder | Fires. Creating while offline is NOT supported in Phase 1 (needs network) |
| Time zone change | Schedule 9:00 reminder, change device zone | Re-open app; confirm time is as intended (stored as an absolute instant) |
| DST | Daily 9:00 reminder across a DST date | Stays 9:00 local |
| Recurrence | Complete a daily / weekly / monthly reminder | Rolls to the next occurrence |
| AI confirmation | "Remind me to call the doctor" (no date) | Asks for a date; Save disabled until chosen |
| AI parse | "Every month on the 25th remind me to pay my credit card" | Monthly rule, day 25, confirm before save |
| AI down | Undeploy the function | Message shown; manual add still works |
| Voice | Tap mic, speak, deny mic once | Text fills in; denial explains how to enable |
| RLS | Two accounts; query the other's reminder id via API | Returns nothing |
| Plan lock | Try `update profiles set plan='premium'` as a user | Plan unchanged |
| Account deletion | Delete account | Signed out; rows gone |

## Phase 2 manual checklist (real devices only; geofencing cannot be tested in a simulator reliably)
| Area | Steps | Expected |
|---|---|---|
| Location permission | Add a place reminder, allow "While using" only | Saved; Places tab asks for "Always"; nothing fires until granted |
| Arrive trigger | Save a place 150 m radius, walk or drive in with app closed | Notification within a few minutes; Done and Snooze work |
| Leave trigger | Save Home with "When I leave", leave | Notification when you exit |
| Active days/time | Set Mon-Fri 09:00-17:00, enter on Sunday | No notification |
| Cooldown | Enter, leave and re-enter within 6 hours | Only one notification |
| Pause | Toggle off on Places | No notification; toggle on restores |
| Many places | Create more than 20 on iOS | Banner says nearest are watched; others activate when you move near them |
| Reboot | Restart phone, then travel | Geofences resume after the app is opened once; OS may need a launch |
| Offline | Airplane mode, then arrive | Still fires (local cache) |
| Vehicle mileage | Interval 5,000 mi, last service 40,000, lead 300; update mileage to 44,800 | One "due soon" reminder; updating again does not repeat |
| Service record | Record oil change at 45,100 | Next due becomes 50,100; alert clears |
| Mileage backwards | Enter a lower mileage | Rejected with a message |
| Registration expiry | Set a date 29 days out | Reminders at 30 (skipped if past), 7 and 0 days |
| Bills | Add monthly bill due in 8 days | Reminders at 7, 3, 1 and 0 days; Mark paid moves due date by one month and re-schedules |
| Month-end bill | Monthly bill on the 31st, mark paid in a 30-day month | Next due returns to the 31st where the month allows |
| Documents | Add passport with expiry and a PDF | Reminders created; View file opens a link that stops working after about a minute |
| RLS on storage | With user B's session, request user A's file path | Denied |
| Delete | Delete bill, document, vehicle | Their generated reminders disappear and no notification fires later |

## Improvement checks (real devices)
| Area | Steps | Expected |
|---|---|---|
| Edit | Tap a reminder title, change time and repeat, save | List updates; old notification gone, new one fires |
| Generated reminder | Open a bill's reminder | Edit is disabled with an explanation |
| Menu on Android | Tap the three dots | All options visible (Edit, snoozes, move, dismiss, delete) |
| Quiet hours | 22:00 to 07:00, reminder at 23:00 | Fires at 07:00; a High priority one fires at 23:00 |
| Follow-ups | Set 15 min, 2 follow-ups, ignore a reminder | Two follow-up notifications, then stop |
| Silent | Choose Silent | No sound (Android uses the silent channel) |
| Many reminders | Create 70 on iOS | App stays responsive; soonest 50 hold notifications and the rest are added as time passes and the app opens |
| Missed repeat | Daily reminder ignored 2 days | Moves to the next future occurrence |
| Offline | Airplane mode, add a reminder 2 minutes ahead | "Saved on this phone", still rings, uploads after reconnect, no duplicate |
| AI consent | Fresh account, use the assistant | Consent prompt first; Not now leaves manual entry working |
| AI limit | Set `FREE_DAILY_LIMIT=2`, call three times | Third call shows the daily limit message |
| Delete account | Upload a file, delete account | Storage folder is empty afterwards |
| Language | Profile > Language > Español | Tabs, Home, Tasks, Profile switch |
| Dashboard | Hide sections | They disappear; reminders remain |
| Screen reader | VoiceOver or TalkBack through Home, Add, Edit | Every control is announced with a sensible name |

## Not yet testable (not built)
Family permissions, multi-device conflict handling beyond last write wins, subscription renewal, calendar dedupe.

## Known gaps to verify first
- `supabase/tests/rls_test.sql` and the CI workflow were written but not run. Run them once; fix the SQL if your Supabase version differs.
- Spanish covers only the screens listed in the README. Other screens are English until translated.
- The app code has not been compiled or run in this environment (no package installs available). Phase 2 adds native modules, so rebuild the development build (`npx expo prebuild --clean`). Run `npm install && npm run typecheck` first and fix any version-specific type errors.
- `expo-notifications` trigger types and `expo-speech-recognition` APIs vary by SDK version.
