# Neon Alley implementation plan

Build the approved design as an Expo component catalog. The app has no existing runtime.

1. Add the blank TypeScript entry, orientation support and native safe areas. Verify Expo dependency compatibility.
2. Define typed colors, scale, typography and artwork in src/design. Check contrast against both surfaces and button fills.
3. Build shared controls, Skia symbols, Grade badges, status feedback and Ride compositions. Keep training decisions in the caller. Use separate touch targets for pause and Shortcut.
4. Compose an interactive App.tsx catalog using the approved references. Exercise selected, unavailable, loading, Recovery and paused examples. Check types and bundle both platforms. Document usage and remaining device checks.
