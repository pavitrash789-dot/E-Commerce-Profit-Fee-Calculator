# India E-Commerce Profit & Fee Calculator

Static Astro + TypeScript + Tailwind CSS calculator for Indian online sellers. Runs 100% client-side with no backend or login.

## Scripts

- `npm run dev` — Start local Astro dev server
- `npm test` — Run Vitest unit tests in `src/lib/`
- `npm run build` — Build static site into `dist/`

## Cloudflare Pages Deployment

- **Framework preset:** Astro
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** `20` or `24` (via `NODE_VERSION` env var if needed)

`wrangler.toml` is pre-configured with `pages_build_output_dir = "dist"`.
