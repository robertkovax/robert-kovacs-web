# Robert Kovacs — academic homepage

A static, responsive website inspired by [Patrick Baudisch’s homepage](https://patrickbaudisch.com/), populated from the **main page only** of [robertkovax.com](https://robertkovax.com/). Content was imported on 6 December 2026.

## Open the website

Open `index.html` directly in a browser. It works without a build, a server, or JavaScript.

For a local HTTP preview, install Node.js 22 or newer and run:

```sh
npm start
```

Then visit `http://127.0.0.1:4173`. No `npm install` is needed; the project has no package dependencies.

## Edit the content

- `content/site.json`: profile, research statement, publication metadata, complete descriptions, external links, and image sources.
- `content/citations.json`: the last saved Google Scholar citation total and successful refresh time.
- `assets/styles.css`: typography, desktop and mobile layouts, focus styles, and print styles.
- `assets/images/`: local optimized images and optional smaller variants. Twenty matching project thumbnails come from Patrick’s homepage and additional papers page; other images come from Robert’s main page or its embedded video posters. The homepage uses direct image sources and loads them immediately for compatibility with local HTML and editor previews; CSS adapts their size for desktop and mobile.
- `assets/documents/`: local copies of the CV and thesis. `assets/documents/papers/` contains all 23 paper PDFs, named by year and project.
- `assets/favicon-adaptive.svg`: the original favicon design, with its original blue in light mode and light blue in dark mode. It follows the browser’s `prefers-color-scheme` preference. `assets/favicon.ico` preserves the original icon as a fallback.
- `scripts/build.mjs`: generates the HTML, text views, publication JSON, crawler files, and `dist/` deployment directory.

After editing content, regenerate and verify the site:

```sh
npm run build
npm run check
```

Commit the regenerated `index.html`, `llms.txt`, `llms-full.txt`, `publications.json`, `citations.json`, and `robots.txt` with your source changes. The disposable `dist/` output is ignored. Changes made directly to generated files will be overwritten by the next build.

The homepage contains all 23 source publications, LEROSH, the thesis, and both art projects. Papers are organized into two sections: **Large scale fabrication** (AirForce, AirTied, then the four PhD papers) and **Other full papers at ACM CHI and ACM UIST** (the remaining papers, newest year first). Original venue and paper-type labels remain visible, including the TEI paper, IEEE paper, and CHI note. Level-Ups is dated CHI 2015, as listed on Patrick’s additional papers page. The AirForce demo awards appear on separate lines within its paper entry, without a separate news section or award photos.

Paper numbers descend continuously from `[23]` to `[1]` in page order. LEROSH and art projects are unnumbered. The original source numbers remain in `content/site.json`; the generated `publications.json` includes both the displayed `number` and the original `sourceNumber`.

Each project has a compact resource row in the order `PDF · youtube · ACM DL · project page`, followed by any patent links. Only available resources appear; Vimeo and IEEE links keep their own labels. All 23 paper PDFs are stored in the repository and served by this website, alongside links to their publisher records. The original PDF download URLs remain in `pdfSource` for provenance; visitors and builds use the local `pdf` paths without fetching those sources. Other resource links come from Patrick’s site and the official Microsoft, HPI, MIT, and Freie Universität Berlin pages. Edit the `pdf`, `video`, `publication`, and `project` fields in `content/site.json` to maintain these links.

This is a single-page website. Matching projects use the external project-page links listed on Patrick’s homepage or additional papers page. Other entries use verified HPI, Microsoft, publisher, or artist resources. No project links point to the former Cargo subpages. Embedded videos are lightweight poster links, with no third-party player loaded on the homepage. Obvious spelling errors were corrected, and the 5DOF paper’s mismatched ACM link was corrected using Patrick’s homepage.

## Publish on GitHub Pages

1. Create an empty repository on GitHub.
2. Connect this local repository and push the `main` branch:

   ```sh
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
   git push -u origin main
   ```

3. In the GitHub repository, open **Settings → Pages**, and select **GitHub Actions** as the build and deployment source.
4. Run the **Deploy static homepage to GitHub Pages** workflow in **Actions**, or push a change to `main`.

The workflow builds and checks the site, then publishes only `dist/`. It uses the URL returned by GitHub Pages to generate the correct canonical URL, social preview URLs, and sitemap. Relative asset paths work for both `USERNAME.github.io` sites and `USERNAME.github.io/REPOSITORY/` project sites.

For other hosting, set `siteUrl` in `content/site.json` to your public URL, including any repository subpath, and run the build. You can also override it with `SITE_URL`:

```powershell
$env:SITE_URL = 'https://YOUR_USERNAME.github.io/YOUR_REPOSITORY/'
npm run build
```

Upload the contents of `dist/`. Before a public URL is configured, canonical and sitemap URLs are intentionally omitted.

## Google Scholar citation counter

The Scholar link displays the saved all-time total, for example `Google Scholar (2,120)`. Its tooltip gives the last successful refresh date. The number is present in the static HTML and `citations.json`, so visitors do not need JavaScript or a request to Google.

The existing Pages workflow refreshes and republishes the site every day at **07:23 Europe/Berlin**, and on ordinary pushes and manual deployments. Before requesting Scholar, it loads the most recent published `citations.json`, preserving that count across clean CI checkouts. If Scholar is blocked, unavailable, or changes its markup, the previous count and successful refresh date remain intact. A lower total returned by Scholar is accepted; citation counts can decrease after records are corrected. This uses the workflow's existing read-only repository access and Pages deployment permissions.

To refresh the local snapshot manually, run `npm run update:citations`, then `npm run build`. Run `npm test` to check parsing, invalid responses, and preservation of the saved count. The scheduled job becomes active when `.github/workflows/pages.yml` is published on `main`.

GitHub may delay scheduled jobs, and automatically disables scheduled workflows in public repositories after 60 days without repository activity. Re-enable the workflow in Actions if this occurs; the existing counter stays visible. See the [GitHub schedule documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

## Search and AI readability

All visible text is present in semantic HTML, without client rendering. The page includes `Person`, `ProfilePage`, `ScholarlyArticle`, and `Thesis` JSON-LD, descriptive image text, stable section anchors, a direct email link, and conventional metadata. `robots.txt` allows crawling. `llms.txt` provides a short overview, `llms-full.txt` preserves the full text, and `publications.json` provides structured metadata. These improve access to the content; crawler discovery and indexing remain controlled by the individual services.

## Validation

`npm run check` verifies publication coverage, complete descriptions, local assets, section links, image text and dimensions, structured data, relative paths, and agreement between the local page and the deployment output.

The local server returned HTTP 200. Browser-based visual inspection could not be completed because the computer-use tool could not verify the current browser URL. Desktop and mobile styles are implemented, but should receive a visual review in a regular browser before publication.

The GitHub workflow follows the [GitHub Pages custom workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
