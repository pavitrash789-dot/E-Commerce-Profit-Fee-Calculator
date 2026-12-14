# Project rules
- Stack: Astro (static), Tailwind CSS, TypeScript. No backend or login.
- Keep all calculations in pure functions in src/lib/, with unit tests.
- Keep fee and tax data in src/data/*.json, each figure with source_url and last_verified.
- Never invent a fee, tax rate or commission. Mark unconfirmed figures "UNVERIFIED".
- Rank providers by cost to the user, never by affiliate commission.
- Label affiliate links and show a disclosure.
- Mobile-first, accessible, light and dark mode. No fake reviews or testimonials.
- Ask before adding a dependency, deleting files or deploying.
