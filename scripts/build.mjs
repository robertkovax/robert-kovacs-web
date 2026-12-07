import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCitationSnapshot } from './citations.mjs';

export async function build(options = {}) {
const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(await fs.readFile(path.join(root, 'content/site.json'), 'utf8'));
const configuredUrl = options.siteUrl ?? (globalThis.process?.env?.SITE_URL || data.siteUrl);
const siteUrl = configuredUrl ? new URL(configuredUrl).href.replace(/\/?$/, '/') : '';
if (siteUrl && !/^https?:\/\//.test(siteUrl)) throw new Error('SITE_URL must be an HTTP(S) URL.');
const absolute = value => siteUrl ? new URL(value, siteUrl).href : value;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const linkTarget = href => href.startsWith('#') || /^mailto:/i.test(href) ? '' : ' target="_blank" rel="noopener"';
const link = (href, label, attrs = '') => `<a href="${escape(href)}"${linkTarget(href)}${attrs ? ' ' + attrs : ''}>${escape(label)}</a>`;
const person = data.person;
const scholarUrl = person.profiles.find(profile => profile.label === 'scholar').url;
const citationSnapshot = validateCitationSnapshot(JSON.parse(await fs.readFile(path.join(root, 'content/citations.json'), 'utf8')), scholarUrl);
const citationCount = new Intl.NumberFormat('en-US').format(citationSnapshot.total);
const citationDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/Berlin' }).format(new Date(citationSnapshot.updatedAt));
const bio = escape(person.bio)
  .replace('Freie Universität Berlin', link(person.affiliationUrl, 'Freie Universität Berlin'))
  .replace('Hasso Plattner Institute', link('https://hpi.de/baudisch/', 'Hasso Plattner Institute'))
  .replace('Patrick Baudisch', link('https://patrickbaudisch.com/', 'Patrick Baudisch'));
const cv = 'assets/documents/cv-robert-kovacs-2026.pdf';
const thesis = 'assets/documents/human-scale-personal-fabrication.pdf';
const authors = value => escape(value).replace(/Robert Kovacs/g, '<strong>Robert Kovacs</strong>');
// Direct, eager image sources also work in local HTML and editor previews.
// CSS handles responsive sizing without requiring srcset URL rewriting.
const img = (image, alt, priority = false) => `<img src="${escape(image.local)}" width="${image.width}" height="${image.height}" alt="${escape(alt)}" loading="eager"${priority ? ' fetchpriority="high"' : ''} decoding="async">`;
const largeScaleIds = ['airforce', 'airtied', 'trusscillator', 'trussformer', 'trussfab', 'protopiper'];
const largeScaleSources = largeScaleIds.map(id => {
  const paper = data.publications.find(paper => paper.id === id);
  if (!paper) throw new Error('Missing large-scale fabrication paper: ' + id);
  return paper;
});
const otherSources = data.publications.filter(paper => !largeScaleIds.includes(paper.id))
  .sort((a, b) => b.year - a.year || b.number - a.number);
const publications = [...largeScaleSources, ...otherSources].map((paper, index) => ({
  ...paper, sourceNumber: paper.number, number: data.publications.length - index
}));
const largeScalePapers = publications.slice(0, largeScaleIds.length);
const otherPapers = publications.slice(largeScaleIds.length);
const paragraphs = value => value.split(/\n+/).filter(Boolean).map(p => `<p class="abstract">${escape(p)}</p>`).join('\n');
const researchStatementText = data.researchStatement.paragraphs.join('\n\n').replace(/\*([^*]+)\*/g, '$1');
const statementParagraph = value => escape(value)
  .replace(/\*([^*]+)\*/g, '<em>$1</em>')
  .replace(/\b(TrussFab|AirTied|TrussFormer|AirForce|Trusscillator)\b/g, name => link('#' + name.toLowerCase(), name));

function renderPaper(paper, project = false) {
  const destination = paper.project || paper.publication || paper.video;
  const destinationLabel = paper.project ? 'project page' : paper.publication ? 'publication' : 'video';
  const videoLabel = paper.video?.includes('vimeo.com') ? 'vimeo' : 'youtube';
  const links = [[paper.pdf, 'PDF'], [paper.video, videoLabel], [paper.publication, paper.publication?.includes('ieeexplore') ? 'IEEE' : 'ACM DL'], [paper.project, 'project page'], ...(paper.patents || []).map(p => [p.url, p.label])].filter(([url]) => url);
  let description = paper.description;
  let exhibitions = '';
  if (description.includes('Exhibited at:')) {
    const [abstract, list] = description.split('Exhibited at:');
    description = abstract.trim();
    exhibitions = `<ul class="exhibitions">${list.split(/\n- /).map(s => s.trim().replace(/^- /, '')).filter(Boolean).map(s => `<li>${escape(s)}</li>`).join('')}</ul>`;
  }
  return `<article class="paper${project ? ' project' : ''}" id="${paper.id}" aria-labelledby="${paper.id}-title">
  <a class="paper-image" href="${escape(destination)}"${linkTarget(destination)} aria-label="${escape(paper.title)} — ${destinationLabel}">${img(paper.image, paper.title)}</a>
  <div class="paper-text">
    <h3 id="${paper.id}-title">${Number.isInteger(paper.number) ? `<span class="paper-number">[${paper.number}]</span>` : ''}${link(destination, paper.title)}</h3>
    ${paper.authors ? `<p class="authors">${authors(paper.authors)}</p>` : ''}
    <p class="venue">${escape(paper.venue)}</p>
    ${paragraphs(description)}${exhibitions}
    ${paper.award ? `<div class="awards">${paper.award.split(/\n+/).map(award => `<span class="award">${escape(award)}</span>`).join('\n')}</div>` : ''}
    <nav class="paper-links resource-links" aria-label="${escape(paper.title)} resources">${links.map(([url, label], index) => `<span class="resource-item">${link(url, label)}${index < links.length - 1 ? ' <span class="resource-separator" aria-hidden="true">·</span>' : ''}</span>`).join(' ')}</nav>
  </div>
</article>`;
}
const schema = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Person', '@id': absolute('#robert-kovacs'), name: person.name, honorificPrefix: person.honorific, alternateName: 'Róbert Kovács', description: researchStatementText, ...(siteUrl ? { url: siteUrl } : {}), image: absolute(person.portrait.local), email: 'mailto:' + person.email, jobTitle: person.role, worksFor: { '@type': 'CollegeOrUniversity', name: person.affiliation, url: 'https://www.fu-berlin.de/' }, alumniOf: { '@type': 'CollegeOrUniversity', name: 'Hasso Plattner Institute' }, knowsAbout: ['Human-computer interaction', 'Robotics', 'Personal fabrication', 'Haptics'], sameAs: person.profiles.filter(p => p.label !== 'CV').map(p => p.url) },
    { '@type': 'ProfilePage', '@id': absolute('#website'), ...(siteUrl ? { url: siteUrl } : {}), name: 'Robert Kovacs — HCI, Robotics, Fabrication & Haptics', inLanguage: 'en', mainEntity: { '@id': absolute('#robert-kovacs') }, hasPart: publications.map(p => ({ '@id': absolute('#' + p.id) })) },
    ...publications.map(p => ({ '@type': 'ScholarlyArticle', '@id': absolute('#' + p.id), headline: p.title, name: p.title, datePublished: String(p.year), author: p.authors.split(/,\s*(?:and\s+)?/).map(name => ({ '@type': 'Person', name: name.replace(/^and /, '').trim() })), abstract: p.description, url: p.publication || p.project, isPartOf: { '@type': 'CreativeWork', name: p.venue }, ...(p.publication?.includes('/doi/') ? { identifier: { '@type': 'PropertyValue', propertyID: 'DOI', value: p.publication.split('/doi/')[1] } } : {}), ...(p.award ? { award: p.award } : {}) })),
    { '@type': 'Thesis', name: data.thesis.title, author: { '@id': absolute('#robert-kovacs') }, url: data.thesis.doi, encoding: { '@type': 'MediaObject', contentUrl: absolute(thesis), encodingFormat: 'application/pdf' } }
  ]
};
const profiles = person.profiles.map(p => {
  const label = ({ CV: 'CV (PDF)', scholar: `Google Scholar (${citationCount})`, acm_dl: 'ACM DL', linkedin: 'LinkedIn', orcid: 'ORCID', github: 'GitHub' })[p.label];
  const attrs = p.label === 'scholar' ? `title="${escape(citationCount + ' citations; last successful refresh ' + citationDate)}" aria-label="${escape('Google Scholar (' + citationCount + ' citations)')}"` : '';
  return link(p.label === 'CV' ? cv : p.url, label, attrs);
});
const description = 'Robert Kovacs, postdoctoral researcher at Freie Universität Berlin. Research in human-computer interaction, robotics, personal fabrication, and haptics.';
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Robert Kovacs — HCI, Robotics, Fabrication &amp; Haptics</title>
  <meta name="description" content="${escape(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="theme-color" content="#8b2346">
  ${siteUrl ? `<link rel="canonical" href="${escape(siteUrl)}">` : ''}
  <meta property="og:type" content="profile">
  <meta property="og:title" content="Robert Kovacs">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:locale" content="en_US">
  ${siteUrl ? `<meta property="og:url" content="${escape(siteUrl)}"><meta property="og:image" content="${escape(absolute(person.portrait.local))}">` : ''}
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="Robert Kovacs">
  <meta name="twitter:description" content="${escape(description)}">
  ${siteUrl ? `<meta name="twitter:image" content="${escape(absolute(person.portrait.local))}">` : ''}
  <link rel="icon" type="image/x-icon" sizes="32x32" href="assets/favicon.ico">
  <link rel="icon" type="image/svg+xml" sizes="any" href="assets/favicon-adaptive.svg">
  <link rel="stylesheet" href="assets/styles.css">
  <link rel="alternate" type="text/plain" title="AI-readable overview" href="llms.txt">
  <link rel="alternate" type="application/json" title="Publication data" href="publications.json">
  <link rel="alternate" type="application/json" title="Google Scholar citation total" href="citations.json">
  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip-link" href="#research">Skip to research</a>
<main id="top">
  <header class="profile" id="contact">
    <div class="portrait">${img(person.portrait, 'Robert Kovacs', true)}</div>
    <div>
      <p class="eyebrow">${escape(person.honorific)}</p>
      <h1>Robert Kovacs</h1>
      <p class="topics">HCI · Robotics · Fabrication · Haptics</p>
      <p class="profile-bio">${bio}</p>
      <nav class="profile-links" aria-label="Professional profiles">${profiles.join('\n')}</nav>
      <p class="email">${link('mailto:' + person.email, person.email)}</p>
    </div>
  </header>
  <nav class="section-nav" aria-label="On this page">${[['#research-statement', 'Research statement'], ['#research', 'Large scale fabrication'], ['#other-papers', 'Other papers'], ['#robotics', 'Robotics R&D'], ['#art', 'Art projects']].map(([href, label]) => link(href, label)).join('\n')}</nav>
  <section id="research-statement" aria-labelledby="research-statement-title">
    <h2 id="research-statement-title">${escape(data.researchStatement.title)}</h2>
    <div class="statement-layout">
      <figure class="statement-photo">${img(data.researchStatement.image, data.researchStatement.image.alt)}</figure>
      <div class="statement-copy">${data.researchStatement.paragraphs.map(p => `<p>${statementParagraph(p)}</p>`).join('\n')}</div>
    </div>
  </section>
  <section id="research" aria-labelledby="research-title">
    <h2 id="research-title">Large scale fabrication</h2>
    ${largeScalePapers.slice(0, 2).map(paper => renderPaper(paper)).join('\n')}
    <aside class="thesis" id="thesis" aria-labelledby="thesis-title"><p class="fact-label">PhD thesis</p><h3 id="thesis-title">${escape(data.thesis.title)}</h3><p>Four full papers. Advised by ${link('https://patrickbaudisch.com/', data.thesis.advisor)} at the ${link('https://hpi.de/baudisch/', 'Hasso Plattner Institute, Human Computer Interaction Lab')}.</p><nav class="paper-links" aria-label="Thesis resources">${link(thesis, 'Thesis (PDF)')}${link(data.thesis.doi, 'DOI: 10.25932/publishup-55539')}</nav></aside>
    ${largeScalePapers.slice(2).map(paper => renderPaper(paper)).join('\n')}
  </section>
  <section id="other-papers" aria-labelledby="other-papers-title"><h2 id="other-papers-title">Other full papers at ACM CHI and ACM UIST</h2>${otherPapers.map(paper => renderPaper(paper)).join('\n')}</section>
  <section id="robotics" aria-labelledby="robotics-title"><h2 id="robotics-title">Robotics R&amp;D</h2>${renderPaper(data.projects[0], true)}</section>
  <section id="art" aria-labelledby="art-title"><h2 id="art-title">art projects</h2>${data.projects.slice(1).map(p => renderPaper(p, true)).join('\n')}</section>
</main>
<footer class="site-footer"><div class="footer-inner"><p>© 2026 Robert Kovacs</p><nav class="footer-links" aria-label="Footer">${link('mailto:' + person.email, 'Contact')}${link('llms.txt', 'Text overview')}${link('#top', 'Back to top')}</nav></div></footer>
</body>
</html>
`.replace(/[\t ]+$/gm, '');

const overview = `# Robert Kovacs\n\n> ${person.honorific} Robert Kovacs is a postdoctoral researcher at Freie Universität Berlin working in HCI, robotics, personal fabrication, and haptics.\n\n## Contact and background\n\n${person.bio}\n\n- Email: ${person.email}\n- Affiliation: ${person.affiliationUrl}\n${person.profiles.map(p => '- [' + p.label + '](' + (p.label === 'CV' ? absolute(cv) : p.url) + ')').join('\n')}\n\n## Research statement\n\n${researchStatementText}\n\n## Resources\n\n- [Complete homepage content](${absolute('llms-full.txt')}): Full project descriptions, authors, venues, awards, and links.\n- [Publications JSON](${absolute('publications.json')}): Structured publication metadata.\n- [Thesis](${absolute(thesis)}): Human-Scale Personal Fabrication. DOI: ${data.thesis.doi}\n\n## Research topics\n\n- Inflatables: AirForce and AirTied.\n- Human-scale personal fabrication: Trusscillator, TrussFormer, TrussFab, and Protopiper.\n- Haptics and accessible virtual reality: PIVOT, Virtual Reality Without Vision, DualPanto, Linespace, Level-Ups, and TurkDeck.\n- Metamaterials, laser cutting, interactive fabrication, and cyber security.\n- Robotics R&D: LEROSH.\n- Art: ad infinitum and pendulum tuning.\n\nContent imported from the public homepage at ${data.source} on ${data.imported}. Only the main page was imported. This is a single-page site; project resources link to external HPI, Microsoft, publisher, and artist pages. Paper numbers descend from ${publications.length} to 1 in page order. Original source numbers are retained as sourceNumber in publications.json.\n`;
const paperText = paper => [
  '### ' + (Number.isInteger(paper.number) ? '[' + paper.number + '] ' : '') + paper.title,
  '', paper.authors, paper.venue, '', paper.description,
  paper.award ? '\nAward: ' + paper.award : '',
  paper.pdf ? 'PDF: ' + absolute(paper.pdf) : '',
  paper.project ? 'Project: ' + paper.project : '',
  paper.publication ? 'Publication: ' + paper.publication : '',
  paper.video ? 'Video: ' + paper.video : '',
  ...(paper.patents || []).map(p => p.label + ': ' + p.url), ''
].join('\n');
const fullText = overview
  + `\n## Citation total\n\nGoogle Scholar: ${citationCount} citations. Last successful refresh: ${citationDate}. Source: ${scholarUrl}\n`
  + '\n## Large scale fabrication\n\n' + largeScalePapers.map(paperText).join('\n')
  + '\n## Other full papers at ACM CHI and ACM UIST\n\n' + otherPapers.map(paperText).join('\n')
  + '\n## Robotics R&D\n\n' + paperText(data.projects[0])
  + '\n## Art projects\n\n' + data.projects.slice(1).map(paperText).join('\n');
const publicationData = { name: person.name, source: data.source, imported: data.imported, publications };

const files = { 'index.html': html, 'llms.txt': overview, 'llms-full.txt': fullText.trimEnd() + '\n', 'publications.json': JSON.stringify(publicationData, null, 2) + '\n', 'citations.json': JSON.stringify(citationSnapshot, null, 2) + '\n', 'robots.txt': 'User-agent: *\nAllow: /\n' + (siteUrl ? '\nSitemap: ' + absolute('sitemap.xml') + '\n' : '') };
if (siteUrl) files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${escape(siteUrl)}</loc></url></urlset>\n`;
// Clear only this generator's named output when switching back to an unconfigured URL.
if (!siteUrl) {
  for (const location of ['sitemap.xml', 'dist/sitemap.xml']) {
    await fs.unlink(path.join(root, location)).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
await fs.mkdir(path.join(root, 'dist'), { recursive: true });
for (const [name, content] of Object.entries(files)) {
  await fs.writeFile(path.join(root, name), content);
  await fs.writeFile(path.join(root, 'dist', name), content);
}
// Only public website assets enter the deployment artifact.
await fs.cp(path.join(root, 'assets'), path.join(root, 'dist/assets'), { recursive: true });
await fs.writeFile(path.join(root, 'dist/.nojekyll'), '');
console.log(`Built homepage: ${data.publications.length} publications, ${data.projects.length} other projects. ${siteUrl ? 'URL: ' + siteUrl : 'Set SITE_URL when publishing for canonical URLs and sitemap.'}`);
return { data, html, schema, siteUrl };
}

export const result = await build();
