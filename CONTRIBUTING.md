# Contributing to VelaPane

Contributions, bug reports, and new modular widgets are very welcome!

## Adding a New Widget in 3 Steps

1. **Create the component** in `src/widgets/MyWidget.tsx` accepting `WidgetProps` (`widget`, `editMode`, `onUpdateConfig`).
2. **Register the type** in `src/types/dashboard.ts` (`WidgetType`) and `src/widgets/registry.ts` (`WIDGET_REGISTRY`).
3. **Add translations & optional settings** in `src/lib/i18n.ts` (both `es` and `en`) and `src/components/WidgetConfigModal.tsx`.

## Development Checks Before Opening a PR

```powershell
# Frontend typecheck & production bundle
npm run build

# Rust backend adversarial & unit tests
cd src-tauri
cargo test --lib
```

## Guidelines
- Never hardcode personal file paths, usernames, or API keys.
- Never execute user-supplied strings through `cmd.exe` or PowerShell.
- Support both dark/light themes via CSS tokens (`var(--bg-surface)`, `var(--text-primary)`, `var(--accent)`).
- Keep UI strings localized in both Spanish (`es`) and English (`en`).
