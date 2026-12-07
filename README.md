# Robert Kovacs — personal website

A responsive static website generated with Node.js, using plain HTML and CSS and no package dependencies. It includes academic and industry versions, structured publication data, and text exports for crawlers.

## Development

Requires Node.js 22 or newer. No `npm install` is needed.

```sh
npm start          # Preview at http://127.0.0.1:4173
npm run build     # Generate the pages and dist/
npm run check     # Check generated pages, links, and assets
npm test          # Run automated tests
```

The root page redirects to `/academia/`. The alternate version is available directly at `/industry/`.

## Adapt for your own website

- Replace the profile and publication data in `content/`, and the images and documents in `assets/`.
- Edit `assets/styles.css` for appearance and `scripts/` for generation, project links, and ordering. Adapt the publication-specific checks and tests to your own data.
- Set `defaultPage` in `content/site.json` to `academia` or `industry` to choose the landing page.

Rebuild after editing source files; direct edits to generated HTML will be overwritten. For GitHub Pages, use the included workflow and select **GitHub Actions** in **Settings → Pages**. For other hosting, set `SITE_URL` when building and upload `dist/`.

## Analytics

Both content pages use the GA4 property configured in `content/site.json` under `analytics`. Google Analytics loads only after a visitor accepts analytics. The Accept/Reject banner remembers the choice for 180 days on the same origin; the footer's **Analytics settings** button lets visitors change it. Withdrawing consent clears Analytics cookies and reloads the page to stop the loaded Google tag. The site remains usable without JavaScript.

Tracking is restricted to the configured production hostnames, so local and file previews send no Analytics events. Advertising consent stays denied, and Google signals and advertising personalization are disabled in the tag configuration. Remove the `analytics` configuration to omit the banner and script entirely.

## License and content rights

The reusable website code, layout, and technical documentation are available under the [MIT License](LICENSE). You may copy and adapt them for your own website while retaining the license and copyright notice.

**Portfolio content © 2026 Robert Kovacs. All rights reserved, except where separate credits or licenses apply.** Biographical and project text, images, figures, research materials, CV, and publication PDFs are excluded from the MIT License. Co-authored publications and third-party materials retain their respective copyright notices and licenses. Replace portfolio content with your own material when reusing the website.
