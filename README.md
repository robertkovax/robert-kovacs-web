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

Coauthor profile links are maintained in `content/author-links.json`, including aliases for name variants. The links come from [Patrick Baudisch’s website](https://patrickbaudisch.com/) and additional profiles supplied by Robert Kovacs. See [COAUTHORS.md](COAUTHORS.md) for the complete list of coauthors with and without available links.

## Analytics

Both content pages use the GA4 property configured in `content/site.json` under `analytics`. Analytics starts automatically on the configured production hostnames, without a consent banner. Local and file previews send no Analytics events.

Advertising consent defaults to denied, and Google signals and advertising personalization are disabled in the tag configuration. No custom events or User-ID are added. GA4's automatic events and any enhanced measurement enabled in the existing web stream are controlled through Google Analytics. Remove the `analytics` configuration to omit the script entirely.

## License and content rights

The reusable website code, layout, and technical documentation are available under the [MIT License](LICENSE). You may copy and adapt them for your own website while retaining the license and copyright notice.

**Portfolio content © 2026 Robert Kovacs. All rights reserved, except where separate credits or licenses apply.** Biographical and project text, images, figures, research materials, CV, and publication PDFs are excluded from the MIT License. Co-authored publications and third-party materials retain their respective copyright notices and licenses. Replace portfolio content with your own material when reusing the website.
