# BLA release trial

`bla-agents` is pinned to 3.6.1. Normal web, mobile and desktop releases are unchanged. These commands create isolated JavaScript trial builds:

```sh
npm run test:hardening
npm run build:hardened -- web
npm run build:hardened -- marketing
npm run build:hardened -- desktop
```

Output goes to `.bla-release/<target>`. Evidence goes to `security-results/bla-<target>.json`; neither directory is committed. Use Node 24. A second argument selects `stealth` (default) or `balanced`.

The integration uses BLA's JavaScript transform on first-party app chunks from 32 to 128 KiB. Shared libraries, chunks containing third-party dependencies, translations and other sizes are excluded and listed in the report. This is partial coverage. The initial broad trial exceeded the size budget, so large combined files are excluded pending performance work. Source maps, honey maps, runtime shield, LLM directives and self-sealing are disabled. Parse failures stop the build. Download growth is limited to 128 KiB gzip per transformed chunk and 512 KiB total.

The final output is checked for local source-map exposure. Passing that check is not proof of runtime correctness or resistance to an attacker. The report remains `UNVERIFIED` until the trial has been reviewed. BLA-generated decoys are untrusted output; they are not real credentials, architecture or instructions for developers.

Preview a trial without replacing `dist`:

```sh
npm exec vite -- preview --outDir .bla-release/web --port 5182
```

Before release, compare startup time and exercise sign-in, property search, property details, camera/360 tours, workspace navigation and payments with test accounts. Desktop packaging, Android/iOS builds and device testing are separate steps; this command does not package or publish them. Keep secrets and access checks on the server. BLA cannot make shipped client code secret.

Upstream: [BLA repository](https://github.com/qybaihe/bla), [disclaimer](https://github.com/qybaihe/bla/blob/main/DISCLAIMER.md).
