# Tasks: Translator USB Interface L/R Channel Fallback

- [X] T001 Extend `lib/audio/AudioService.ts` with explicit `forceStereo`/`dtx`/`red`, USB Web Audio `ChannelSplitterNode` L/R pipeline, dual RMS meters, `setMonoChannel()`, `switchTranslatorCaptureMode()`, `sampleRate` matching, `OverconstrainedError` fallback, and clean resource release
- [X] T002 Add collapsed **Advanced Audio Settings** panel (USB Interface Fallback toggle, Left/Right input picker, dual L/R meters) and ~4s Mono no-signal fallback hint to `app/translator/room/[token]/page.tsx`
- [X] T003 Run `npx tsc --noEmit` and `npm run build` to verify zero TypeScript or build errors
