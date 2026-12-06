import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function build(options = {}) {
const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(await fs.readFile(path.join(root, 'content/site.json'), 'utf8'));
const configuredUrl = options.siteUrl ?? (globalThis.process?.env?.SITE_URL || data.siteUrl);
const siteUrl = configuredUrl ? new URL(configuredUrl).href.replace(/\/?$/, '/') : '';
if (siteUrl && !/^https?:\/\//.test(siteUrl)) throw new Error('SITE_URL must be an HTTP(S) URL.');
const absolute = value => siteUrl ? new URL(value, siteUrl).href : value;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const link = (href, label, attrs = '') => `<a href="${escape(href)}"${attrs ? ' ' + attrs : ''}>${escape(label)}</a>`;
const person = data.person;
const cv = 'assets/documents/cv-robert-kovacs-2026.pdf';
const thesis = 'assets/documents/human-scale-personal-fabrication.pdf';
const authors = value => escape(value).replace(/Robert Kovacs/g, '<strong>Robert Kovacs</strong>');
// Direct, eager image sources also work in local HTML and editor previews.
// CSS handles responsive sizing without requiring srcset URL rewriting.
const img = (image, alt, priority = false) => `<img src="${escape(image.local)}" width="${image.width}" height="${image.height}" alt="${escape(alt)}" loading="eager"${priority ? ' fetchpriority="high"' : ''} decoding="async">`;
const byNumber = number => data.publications.find(paper => paper.number === number);
const paragraphs = value => value.split(/\n+/).filter(Boolean).map(p => `<p class="abstract">${escape(p)}</p>`).join('\n');
const researchStatementText = data.researchStatement.paragraphs.join('\n\n').replace(/\*([^*]+)\*/g, '$1');
const statementParagraph = value => escape(value)
  .replace(/\*([^*]+)\*/g, '<em>$1</em>')
  .replace(/\b(TrussFab|AirTied|TrussFormer|AirForce|Trusscillator)\b/g, name => link('#' + name.toLowerCase(), name));

function renderPaper(paper, project = false) {
  const destination = paper.project || paper.publication || paper.video;
  const destinationLabel = paper.project ? 'project page' : paper.publication ? 'publication' : 'video';
  const links = [[paper.project, 'Project page'], [paper.publication, paper.publication?.includes('ieeexplore') ? 'IEEE' : 'ACM DL'], [paper.video, 'Video'], ...(paper.patents || []).map(p => [p.url, p.label])].filter(([url]) => url);
  let description = paper.description;
  let exhibitions = '';
  if (description.includes('Exhibited at:')) {
    const [abstract, list] = description.split('Exhibited at:');
    description = abstract.trim();
    exhibitions = `<ul class="exhibitions">${list.split(/\n- /).map(s => s.trim().replace(/^- /, '')).filter(Boolean).map(s => `<li>${escape(s)}</li>`).join('')}</ul>`;
  }
  return `<article class="paper${project ? ' project' : ''}" id="${paper.id}" aria-labelledby="${paper.id}-title">
  <a class="paper-image" href="${escape(destination)}" aria-label="${escape(paper.title)} — ${destinationLabel}">${img(paper.image, paper.title)}</a>
  <div class="paper-text">
    <${project ? 'h3' : 'h4'} id="${paper.id}-title">${link(destination, paper.title)}</${project ? 'h3' : 'h4'}>
    ${paper.authors ? `<p class="authors">${authors(paper.authors)}</p>` : ''}
    <p class="venue">${escape(paper.venue)}</p>
    ${paragraphs(description)}${exhibitions}
    ${paper.award ? `<p class="award">${escape(paper.award)}</p>` : ''}
    <nav class="paper-links" aria-label="${escape(paper.title)} resources">${links.map(([url, label]) => link(url, label)).join('\n')}</nav>
  </div>
</article>`;
}
const group = (id, title, numbers) => `<div class="research-group" id="${id}"><div class="research-heading"><h3>${title}</h3></div>${numbers.map(n => renderPaper(byNumber(n))).join('\n')}</div>`;
const schema = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Person', '@id': absolute('#robert-kovacs'), name: person.name, honorificPrefix: person.honorific, alternateName: 'Róbert Kovács', description: researchStatementText, ...(siteUrl ? { url: siteUrl } : {}), image: absolute(person.portrait.local), email: 'mailto:' + person.email, jobTitle: person.role, worksFor: { '@type': 'CollegeOrUniversity', name: person.affiliation, url: 'https://www.fu-berlin.de/' }, alumniOf: { '@type': 'CollegeOrUniversity', name: 'Hasso Plattner Institute' }, knowsAbout: ['Human-computer interaction', 'Robotics', 'Personal fabrication', 'Haptics'], sameAs: person.profiles.filter(p => p.label !== 'CV').map(p => p.url) },
    { '@type': 'ProfilePage', '@id': absolute('#website'), ...(siteUrl ? { url: siteUrl } : {}), name: 'Robert Kovacs — HCI, Robotics, Fabrication & Haptics', inLanguage: 'en', mainEntity: { '@id': absolute('#robert-kovacs') }, hasPart: data.publications.map(p => ({ '@id': absolute('#' + p.id) })) },
    ...data.publications.map(p => ({ '@type': 'ScholarlyArticle', '@id': absolute('#' + p.id), headline: p.title, name: p.title, datePublished: String(p.year), author: p.authors.split(/,\s*(?:and\s+)?/).map(name => ({ '@type': 'Person', name: name.replace(/^and /, '').trim() })), abstract: p.description, url: p.publication || p.project, isPartOf: { '@type': 'CreativeWork', name: p.venue }, ...(p.publication?.includes('/doi/') ? { identifier: { '@type': 'PropertyValue', propertyID: 'DOI', value: p.publication.split('/doi/')[1] } } : {}), ...(p.award ? { award: p.award } : {}) })),
    { '@type': 'Thesis', name: data.thesis.title, author: { '@id': absolute('#robert-kovacs') }, url: data.thesis.doi, encoding: { '@type': 'MediaObject', contentUrl: absolute(thesis), encodingFormat: 'application/pdf' } }
  ]
};
const profiles = person.profiles.map(p => link(p.label === 'CV' ? cv : p.url, ({ CV: 'CV (PDF)', scholar: 'Google Scholar', acm_dl: 'ACM DL', linkedin: 'LinkedIn', orcid: 'ORCID', github: 'GitHub' })[p.label]));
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
      <p class="role">Postdoctoral researcher at<br>${link(person.affiliationUrl, person.affiliation)}</p>
      <nav class="profile-links" aria-label="Professional profiles">${profiles.join('\n')}</nav>
      <p class="email">${link('mailto:' + person.email, person.email)}</p>
    </div>
  </header>
  <div class="about" aria-label="Background">
    <div><p class="fact-label">PhD</p><p class="fact-text">Hasso Plattner Institute, Human Computer Interaction Lab.<br>Advised by ${link('https://patrickbaudisch.com/', 'Patrick Baudisch')}.</p></div>
    <div><p class="fact-label">Industry experience</p><p class="fact-text">Microsoft Research (intern), Interactive-Scape GmbH,<br>nFrontier GmbH.</p></div>
  </div>
  <nav class="section-nav" aria-label="On this page">${[['#research-statement', 'Research statement'], ['#news', 'News'], ['#research', 'Research'], ['#robotics', 'Robotics R&D'], ['#thesis', 'PhD thesis'], ['#art', 'Art projects']].map(([href, label]) => link(href, label)).join('\n')}</nav>
  <section id="research-statement" aria-labelledby="research-statement-title">
    <h2 id="research-statement-title">${escape(data.researchStatement.title.toLowerCase())}</h2>
    <div class="statement-layout">
      <figure class="statement-photo">${img(data.researchStatement.image, data.researchStatement.image.alt)}</figure>
      <div class="statement-copy">${data.researchStatement.paragraphs.map(p => `<p>${statementParagraph(p)}</p>`).join('\n')}</div>
    </div>
  </section>
  <section id="news" aria-labelledby="news-title">
    <h2 id="news-title">news</h2>
    <div class="news-layout">
      <div class="news-images"><a href="#airforce" aria-label="Read about AirForce">${img(data.news.image, 'AirForce demonstration at UIST 2026')}</a><a href="${data.news.certificate.local}" aria-label="View the UIST 2026 Best Demo Award certificate">${img(data.news.certificate, 'UIST 2026 Best Demo Award certificate for AirForce')}</a></div>
      <div><p class="date"><time datetime="${data.news.date}">6 November 2026</time></p><h3 class="news-title">${escape(data.news.title)}</h3><p class="news-description">${link('#airforce', data.news.description)}</p><p class="news-venue">${escape(data.news.venue)}</p></div>
    </div>
  </section>
  <section id="research" aria-labelledby="research-title">
    <h2 id="research-title">research &amp; publications</h2>
    <p class="section-intro">Human-computer interaction, robotics, fabrication, and haptics.</p>
    ${group('recent-work', 'Recent papers', [24, 23])}
    ${group('inflatables', 'Inflatables', [22, 20])}
    <div class="research-group" id="robotics"><div class="research-heading"><h3>Robotics R&amp;D</h3></div>${renderPaper(data.projects[0])}</div>
    <div class="research-group" id="human-scale"><div class="research-heading"><h3>Human-scale personal fabrication</h3></div>
      <aside class="thesis" id="thesis" aria-labelledby="thesis-title"><p class="fact-label">PhD thesis</p><h3 id="thesis-title">${escape(data.thesis.title)}</h3><p>Four full papers. Advised by ${link('https://patrickbaudisch.com/', data.thesis.advisor)} at the ${link('https://hpi.de/baudisch/', 'Hasso Plattner Institute, Human Computer Interaction Lab')}.</p><nav class="paper-links" aria-label="Thesis resources">${link(thesis, 'Thesis (PDF)')}${link(data.thesis.doi, 'DOI: 10.25932/publishup-55539')}</nav></aside>
      ${[19, 18, 17, 16].map(n => renderPaper(byNumber(n))).join('\n')}
    </div>
    ${group('microsoft-research', 'Internship at Microsoft Research', [15, 14])}
    ${group('metamaterials', 'Metamaterial mechanisms', [13, 12, 11])}
    ${group('laser-cutting', 'Laser cutting &amp; fabrication', [10, 9, 8, 7, 6])}
    ${group('accessible-haptics', 'Haptic interfaces for blind users', [5, 4])}
    ${group('virtual-reality', 'Haptic feedback in virtual reality', [3, 2])}
    ${group('cyber-security', 'Cyber security', [1])}
  </section>
  <section id="art" aria-labelledby="art-title"><h2 id="art-title">art projects</h2>${data.projects.slice(1).map(p => renderPaper(p, true)).join('\n')}</section>
</main>
<footer class="site-footer"><div class="footer-inner"><p>© 2026 Robert Kovacs</p><nav class="footer-links" aria-label="Footer">${link('mailto:' + person.email, 'Contact')}${link('llms.txt', 'Text overview')}${link('#top', 'Back to top')}</nav></div></footer>
</body>
</html>
`.replace(/[\t ]+$/gm, '');

const overview = `# Robert Kovacs\n\n> ${person.honorific} Robert Kovacs is a postdoctoral researcher at Freie Universität Berlin working in HCI, robotics, personal fabrication, and haptics.\n\n## Contact and background\n\n- Email: ${person.email}\n- Affiliation: ${person.affiliationUrl}\n- PhD: Hasso Plattner Institute, Human Computer Interaction Lab; advised by Patrick Baudisch.\n- Industry experience: Microsoft Research intern, Interactive-Scape GmbH, nFrontier GmbH.\n${person.profiles.map(p => '- [' + p.label + '](' + (p.label === 'CV' ? absolute(cv) : p.url) + ')').join('\n')}\n\n## Research statement\n\n${researchStatementText}\n\n## Resources\n\n- [Complete homepage content](${absolute('llms-full.txt')}): Full project descriptions, authors, venues, awards, and links.\n- [Publications JSON](${absolute('publications.json')}): Structured publication metadata.\n- [Thesis](${absolute(thesis)}): Human-Scale Personal Fabrication. DOI: ${data.thesis.doi}\n\n## Research topics\n\n- Inflatables: AirForce and AirTied.\n- Human-scale personal fabrication: Trusscillator, TrussFormer, TrussFab, and Protopiper.\n- Haptics and accessible virtual reality: PIVOT, Virtual Reality Without Vision, DualPanto, Linespace, Level-Ups, and TurkDeck.\n- Metamaterials, laser cutting, interactive fabrication, and cyber security.\n- Robotics R&D: LEROSH.\n- Art: ad infinitum and pendulum tuning.\n\nContent imported from the public homepage at ${data.source} on ${data.imported}. Only the main page was imported. This is a single-page site; project resources link to external HPI, Microsoft, publisher, and artist pages. Original publication numbers are preserved in publications.json, including the source's numbering gap.\n`;
const fullText = overview + '\n## News\n\n' + data.news.date + ' — ' + data.news.title + '\n' + data.news.description + '\n' + data.news.venue + '\n\n## Publications\n\n' + data.publications.map(p => `### ${p.title}\n\n${p.authors}\n${p.venue}\n\n${p.description}\n${p.award ? '\nAward: ' + p.award + '\n' : ''}\n${p.project ? 'Project: ' + p.project + '\n' : ''}${p.publication ? 'Publication: ' + p.publication + '\n' : ''}${p.video ? 'Video: ' + p.video + '\n' : ''}${(p.patents || []).map(t => t.label + ': ' + t.url).join('\n')}`).join('\n') + '\n## Other projects\n\n' + data.projects.map(p => `### ${p.title}\n\n${p.venue}\n${p.authors}\n\n${p.description}\n\n${p.project ? 'Project: ' + p.project + '\n' : ''}${p.video ? 'Video: ' + p.video + '\n' : ''}`).join('\n');
const publicationData = { name: person.name, source: data.source, imported: data.imported, publications: data.publications };
const files = { 'index.html': html, 'llms.txt': overview, 'llms-full.txt': fullText.trimEnd() + '\n', 'publications.json': JSON.stringify(publicationData, null, 2) + '\n', 'robots.txt': 'User-agent: *\nAllow: /\n' + (siteUrl ? '\nSitemap: ' + absolute('sitemap.xml') + '\n' : '') };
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
