# GRIDJOBS theme development

Themes are presentation-only presets. Vacancy data, links, filtering and saved-job behavior use one shared card contract. A theme must not add executable code to imported settings or change job data.

## Add a theme

1. Add a unique lowercase slug, display name and short description to `frontend/themes/registry.ts`.
2. Add the visual rules to the preset section at the end of `frontend/style.css`, using `:root[data-card-style="your-slug"]` for catalogue cards and `[data-card-style="your-slug"]` for the live preview where necessary.
3. Add a small CSS thumbnail treatment to `.preset-sample[data-card-style="your-slug"]` so the option is recognizable before selection.
4. Keep the shared card structure and link and bookmark controls intact. Use only CSS and the existing vacancy fields.
5. Run `npm run themes:check` and `npm run build`, then inspect desktop and mobile widths before opening a pull request.

## Design tokens

The shared token contract is in `frontend/themes/tokens.ts`. Core runtime properties include `--canvas`, `--surface`, `--ink`, `--muted`, `--line`, `--team`, `--card-radius`, `--card-scale`, `--text-scale`, and `--grid-columns`. Use those properties instead of embedding unrelated colors throughout a theme. Employer color can be disabled by the user, so the card must remain readable in neutral mode.

## Responsive layout

Themes must work with the shared grid: the chosen 1–4 columns apply on desktop, the catalogue moves to two columns on tablet, and one column on mobile. Do not set fixed card widths. Preserve the footer action at the bottom and allow long company names and job titles to wrap or truncate safely.

## Contrast and accessibility

- Maintain readable text contrast in both light and dark themes.
- Keep focus indicators visible and preserve semantic headings, buttons, links and labels.
- Do not communicate status through color alone.
- Respect reduced-motion preferences and the user’s animation setting.
- Keep interactive targets usable on touch screens.

## Employer logos

Use only official assets already available in `frontend/public/team-icons/` or assets whose use is authorized and whose origin is documented. Do not recreate logos as text, initials or arbitrary shapes. An unavailable logo should remain absent; the company name is the text alternative.

## Minimal preset example

```css
:root[data-card-style="example"] .card,
[data-card-style="example"] .preview-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  box-shadow: none;
}

:root[data-card-style="example"] .card-foot a {
  background: transparent;
  color: var(--team);
}
```

Register the slug in `frontend/themes/registry.ts` and add a matching thumbnail selector. Theme settings are validated against the registry; importing a configuration cannot load JavaScript or CSS from an arbitrary source.

## Pull requests

Include the registry entry, card and preview styling, thumbnail, and any needed documentation in one pull request. Explain how the theme handles brand colors, light and dark modes, narrow screens, and reduced motion. Attach screenshots at desktop and mobile widths. The automated theme structure check must pass.
