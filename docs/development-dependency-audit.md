# Root development dependency audit, 2026-12-17

Root lockfile at 265fc2d. Reproduce with `npm audit --json` and
`npm ls --all --package-lock-only`. The 16 package findings (3 critical,
8 high, 5 moderate) include inherited risk, not 16 independent exploits.
Both `npm audit --omit=dev` and `npm --prefix functions audit --omit=dev`
reported zero. This is a dependency-path assessment, not exploit testing.

## Critical

- **vite 5.4.21** (direct, also used by Vitest): a reachable development
  server can expose files or allow code execution. Editor integration adds
  Windows-specific risk. Hosting serves static output, not this server.
- **vitest 2.1.9** (direct): file access and execution risks when its UI/API
  server is accessible. CI runs once with vitest run, not the UI.
- **vitest -> tinypool 1.1.1**: polluted worker options could lead to code
  execution in test workers. The audit does not establish an attacker-controlled
  options path here. Do not run untrusted branches with privileged credentials.

## Other paths

H = high, M = moderate. Representative locked paths, including inherited findings:

| Chain | Practical exposure |
| --- | --- |
| vite -> esbuild 0.21.5 (M) | Cross-origin reads from esbuild's own development server; bundling alone does not establish that server is running. |
| vitest -> @vitest/mocker 2.1.9 (M), vite-node 2.1.9 (M) | Mock registration and file access in exposed test tooling; vite-node inherits Vite risk. Local verification uses vite-node. |
| autoprefixer -> browserslist 4.28.2 (H) -> baseline-browser-mapping 2.10.19 (M) | Untrusted queries, custom statistics or invalid inputs can crash builds or exhaust memory. |
| postcss 8.5.10 (H) -> source-map-js 1.2.1 (H), nanoid 3.3.11 (H) | Untrusted CSS source maps can disclose local files or stall processing. Invalid generator sizes can hang tooling; no visitor-controlled size path identified. |
| tailwindcss -> postcss-nested -> postcss-selector-parser 6.1.2 (M) | Pathological CSS selectors can exhaust processing resources during builds. |
| lighthouse -> puppeteer-core 25.8.0 (H) -> chromium-bidi 17.0.2 (H) -> zod 3.25.76 (H) | Inherited browser automation risk from oversized protocol collections exhausting memory during validation. Local Lighthouse targets the preview, not arbitrary visitor URLs. |
| lighthouse -> ws 7.5.13 (H); lighthouse -> puppeteer-core -> ws 8.21.3 (same finding) | A hostile WebSocket peer could exhaust memory through automatic responses. Keep browser debugging local. |

## Separate remediation PR

Prioritize compatible patched Vite and Vitest releases together, checking
vite-node scripts and Node 22 support. Refresh CSS tooling and Lighthouse
through their owning packages, avoiding forced major overrides. Keep dev,
test and debugging services loopback-only. Validate clean installs, full
and production audits, canonical verification, Lighthouse, and the built
artifact scan. Track residual advisories explicitly; do not relax CI.
No dependency changes are part of this documentation update.
