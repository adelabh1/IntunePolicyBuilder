# Intune Policy Builder

A free, open-source tool for Intune admins to browse Windows compliance and configuration policies, edit setting values, and export Microsoft Graph API-ready JSON.

---

## What it does

- Browse a curated library of Windows compliance and configuration profiles
- Edit setting values before exporting — dropdowns, number inputs, time pickers
- Export JSON that maps directly to Microsoft Graph API property names
- Download or copy to clipboard, ready to import into Intune

## Stack

Plain HTML, CSS, and JavaScript. No frameworks, no backend.

## Run locally (Node.JS required)

```bash
git clone https://github.com/your-username/intune-policy-builder
cd intune-policy-builder
npx serve .
```

Then open `http://localhost:3000`.

> Must be served over HTTP — `fetch()` won't work via `file://`

## Contributing

Policies live in `policies.json`. To add one, follow the existing structure and open a pull request; no code knowledge required.

## Roadmap

- More policies (AppLocker, Certificate profiles, Defender ASR rules, macOS)
- CIS benchmark alignment tags
- Baseline presets (Microsoft Security Baseline, CIS Level 1)