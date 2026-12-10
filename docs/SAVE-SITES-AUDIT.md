# Document `.save()` audit (1.43.5)

`Synagogue`, `CommunityOnboardingRequest`, `OnboardingInvite`, `MemorialPersonInvite`, and `StoredTranslation` use `validateModifiedOnly: true`. A save of an existing document validates only modified paths. New documents still validate in full. Hayom Yom was not changed.

Existing-document writes below use `updateOne` with `$set` of the changed paths only. `runValidators` is left off, matching the admin update helpers.

| Site | Decision |
| --- | --- |
| `routes/admin.js` | Already `Synagogue.updateOne` for settings, people, events, slideshow, display. No `.save()`. |
| `routes/public-submission.js` | Already `updateOne`. |
| `routes/grave-scan.js` | Persists through `lib/grave-scan.js` `updateOne`. |
| `routes/master.js` community create (`newSynagogue.save`) | Kept. Brand-new `Synagogue`. |
| `routes/master.js` `new OnboardingInvite(...).save()` | Kept. Brand-new invite. |
| `routes/master.js` onboarding approve `request.save()` | Converted to `CommunityOnboardingRequest.updateOne` (`status`, `reviewedAt`, `createdSynagogueSlug`). |
| `routes/master.js` onboarding reject `request.save()` | Converted to `updateOne` (`status`, `reviewedAt`, `rejectReason`). |
| `routes/master.js` community edit | Already `updateOne`. |
| `routes/onboarding.js` `new CommunityOnboardingRequest(...).save()` | Kept. Brand-new request. |
| `lib/onboarding-approve.js` `new Synagogue(...).save()` | Kept. Brand-new community. |
| `lib/name-normalization-run.js` | Already driver `updateOne`. No document `.save()`. |
| `lib/migrate-deceased-gender.js` | Already bulk `updateOne`. |
| `lib/saved-views.js`, `lib/grave-scan.js`, `lib/community-qr-on-demand.js`, `lib/public-submission-persist.js`, `lib/yahrzeit-push.js`, `lib/yahrzeit-reminders.js`, `lib/admin-yahrzeit-persisted.js`, `lib/refresh-display-screens.js`, `lib/public-submission-deceased.js`, `lib/person-hebrew-backfill.js`, `lib/seed-people-photos.js`, `lib/migrations/migrate-remove-photos-drive-folder.js` | Already `updateOne`. |
| `lib/mymemory-translate.js` | `StoredTranslation.findOneAndUpdate` (upsert of one translation). Not a loaded-document `.save()`. |
| `lib/hayom-yom-store.js` | `findOneAndUpdate`. Not changed (Hayom Yom). |
| `scripts/seed.js` `newSynagogue.save()` | Kept. Brand-new document. |
| `scripts/set-presentation-overlay.js` | Converted to `updateOne` `$set: { presentationOverlay }`. |
| `scripts/fix-timezones.js` | Converted to `updateOne` `$set: { 'location.timezone' }`. |
| `scripts/import-yizkor.js` | Converted to `updateOne` of people, cites, title, weekly chapter. |
| `scripts/backfill-default-qr.js` | Converted to `updateOne` of the QR fields the planner changed. |
| `scripts/restore-novosibirsk.js` | Converted to `updateOne` of people, cites, title, timezone, weekly chapter. |
| `app.js` scheduler / push startup | No document `.save()`. Push and QR startup already use `updateOne`. |
