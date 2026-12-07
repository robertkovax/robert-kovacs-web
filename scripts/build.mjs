import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCitationSnapshot } from './citations.mjs';
import { createSitePlan, publicationGroups, renderRootRedirect } from './site-structure.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cv = 'assets/documents/cv-robert-kovacs-2026.pdf';
const thesis = 'assets/documents/human-scale-personal-fabrication.pdf';
const projectNames = ['TrussFab','AirTied','TrussFormer','AirForce','Trusscillator'];

export async function build(options = {}) {
  const [data, academia, industry, savedCitations] = await Promise.all(
    ['site','academia','industry','citations'].map(async name => JSON.parse(await fs.readFile(path.join(root, 'content', name + '.json'), 'utf8')))
  );
  const plan = createSitePlan(data, options.defaultPage ?? data.defaultPage);
  const analytics = data.analytics?.measurementId ? data.analytics : null;
  if (analytics && (!/^G-[A-Z0-9]+$/.test(analytics.measurementId) || !Array.isArray(analytics.hosts) || !analytics.hosts.length)) throw new Error('Analytics requires a GA4 measurement ID and production hosts.');
  const views = { academia, industry };
  const person = data.person;
  const configuredUrl = options.siteUrl ?? (process.env.SITE_URL || data.siteUrl);
  const siteUrl = configuredUrl ? new URL(configuredUrl).href.replace(/\/?$/, '/') : '';
  if (siteUrl && !/^https?:\/\//.test(siteUrl)) throw new Error('SITE_URL must be an HTTP(S) URL.');
  const absolute = value => siteUrl ? new URL(value, siteUrl).href : value;
  const scholarUrl = person.profiles.find(profile => profile.label === 'scholar').url;
  const citations = validateCitationSnapshot(savedCitations, scholarUrl);
  const citationCount = new Intl.NumberFormat('en-US').format(citations.total);
  const citationDate = new Intl.DateTimeFormat('en-GB', {dateStyle:'long',timeZone:'Europe/Berlin'}).format(new Date(citations.updatedAt));
  const files = {'citations.json':JSON.stringify(citations,null,2)+'\n'};
  const pages = [];

  for (const route of plan.routes) {
    const view = views[route.audience];
    const academic = route.audience === 'academia';
    const prefix = route.path ? '../' : '';
    const local = href => /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href) ? href : prefix + href;
    const resource = href => siteUrl ? absolute(href) : local(href);
    const pageAbsolute = href => siteUrl ? new URL(href, absolute(route.path)).href : href;
    const canonical = siteUrl ? absolute(route.path) : '';
    const target = href => href.startsWith('#') || /^mailto:/i.test(href) ? '' : ' target="_blank" rel="noopener"';
    const link = (href,label,attrs='') => `<a href="${escape(local(href))}"${target(href)}${attrs ? ' '+attrs : ''}>${escape(label)}</a>`;
    const image = (item,alt,priority=false) => `<img src="${escape(local(item.local))}" width="${item.width}" height="${item.height}" alt="${escape(alt)}" loading="eager"${priority ? ' fetchpriority="high"' : ''} decoding="async">`;
    const inline = (value, replacements=[]) => {
      const byLabel = new Map(replacements.map(item => [item.label,item.url]));
      const expression = replacements.length ? new RegExp('('+[...byLabel.keys()].sort((a,b)=>b.length-a.length).map(escapePattern).join('|')+')','g') : null;
      return (expression ? value.split(expression) : [value]).map(part => byLabel.has(part) ? link(byLabel.get(part),part) : escape(part).replace(/\*([^*]+)\*/g,'<em>$1</em>')).join('');
    };
    const missionLinks = projectNames.map(name => ({label:name,url:'#'+name.toLowerCase()}));
    const {groups,publications} = publicationGroups(data,route.audience,view.paperSummaries);
    const statementText = academic
      ? [view.mission.lead,view.mission.body,view.mission.outlook].join(' ').replace(/\*([^*]+)\*/g,'$1')
      : view.researchStatement.paragraphs.join('\n\n').replace(/\*([^*]+)\*/g,'$1');
    const authors = value => escape(value).replace(/Robert Kovacs/g,'<strong>Robert Kovacs</strong>');

    function renderPaper(paper, project=false) {
      const destination = paper.project || paper.publication || paper.video;
      const destinationLabel = paper.project ? 'project page' : paper.publication ? 'publication' : 'video';
      const links = [[paper.pdf,'PDF'],[paper.video,paper.video?.includes('vimeo.com') ? 'vimeo' : 'youtube'],[paper.publication,paper.publication?.includes('ieeexplore') ? 'IEEE' : 'ACM DL'],[paper.project,'project page'],...(paper.patents || []).map(patent => [patent.url,patent.label])].filter(([url]) => url);
      let description = paper.summary || paper.description;
      let exhibitions = '';
      if (description.includes('Exhibited at:')) {
        const [abstract,list] = description.split('Exhibited at:');
        description = abstract.trim();
        exhibitions = `<ul class="exhibitions">${list.split(/\n- /).map(text => text.trim().replace(/^- /,'')).filter(Boolean).map(text => `<li>${escape(text)}</li>`).join('')}</ul>`;
      }
      return `<article class="paper${project ? ' project' : ''}" id="${paper.id}" aria-labelledby="${paper.id}-title">
  <a class="paper-image" href="${escape(local(destination))}"${target(destination)} aria-label="${escape(paper.title)} — ${destinationLabel}">${image(paper.image,paper.title)}</a>
  <div class="paper-text">
    <h3 id="${paper.id}-title">${Number.isInteger(paper.number) ? `<span class="paper-number">[${paper.number}]</span>` : ''}${link(destination,paper.title)}</h3>
    ${paper.authors ? `<p class="authors">${authors(paper.authors)}</p>` : ''}
    <p class="venue">${escape(paper.venue)}</p>
    ${description.split(/\n+/).filter(Boolean).map(paragraph => `<p class="abstract">${escape(paragraph)}</p>`).join('\n')}${exhibitions}
    ${paper.award ? `<div class="awards">${paper.award.split(/\n+/).map(award => `<span class="award">${escape(award)}</span>`).join('\n')}</div>` : ''}
    <nav class="paper-links resource-links" aria-label="${escape(paper.title)} resources">${links.map(([url,label],index) => `<span class="resource-item">${link(url,label)}${index < links.length-1 ? ' <span class="resource-separator" aria-hidden="true">·</span>' : ''}</span>`).join(' ')}</nav>
  </div>
</article>`;
    }

    const profileLinks = person.profiles.map(profile => {
      const label = {CV:academic ? 'CV' : 'CV (PDF)',scholar:data.showCitationCount ? `Google Scholar (${citationCount})` : 'Google Scholar',acm_dl:'ACM DL',linkedin:'LinkedIn',orcid:'ORCID',github:'GitHub'}[profile.label];
      const attrs = profile.label === 'scholar' && data.showCitationCount ? `title="${escape(citationCount+' citations; last successful refresh '+citationDate)}" aria-label="${escape('Google Scholar ('+citationCount+' citations)')}"` : '';
      return link(profile.label === 'CV' ? view.cv || cv : profile.url,label,attrs);
    });
    if (academic) profileLinks.push(link('mailto:'+person.email,'email'));
    const thesisOpener = `<p class="profile-thesis"><strong>PhD Thesis:</strong> ${link(thesis,data.thesis.title)} · ${link(thesis,'PDF')} · ${link(data.thesis.doi,'DOI')}</p>`;
    const thesisBlock = `<aside class="thesis" id="thesis" aria-labelledby="thesis-title"><p class="fact-label">PhD thesis</p><h3 id="thesis-title">${escape(data.thesis.title)}</h3><p>Four full papers. Advised by ${link('https://patrickbaudisch.com/',data.thesis.advisor)} at the ${link('https://hpi.de/baudisch/','Hasso Plattner Institute, Human Computer Interaction Lab')}.</p><nav class="paper-links" aria-label="Thesis resources">${link(thesis,'Thesis (PDF)')}${link(data.thesis.doi,'DOI: 10.25932/publishup-55539')}</nav></aside>`;
    const mission = academic ? `<section id="mission" aria-labelledby="mission-title">
    <span id="research-statement" aria-hidden="true"></span>
    <h2 id="mission-title">${escape(view.mission.title)}</h2>
    <p class="mission-copy"><strong class="mission-lead">${escape(view.mission.lead)}</strong> ${inline(view.mission.body,missionLinks)} ${escape(view.mission.outlook)}</p>
  </section>` : `<section id="research-statement" aria-labelledby="research-statement-title"><h2 id="research-statement-title">${escape(view.researchStatement.title)}</h2><div class="statement-layout"><figure class="statement-photo">${image(view.researchStatement.image,view.researchStatement.image.alt)}</figure><div class="statement-copy">${view.researchStatement.paragraphs.map(paragraph => `<p>${inline(paragraph,missionLinks)}</p>`).join('\n')}</div></div></section>`;
    const sectionNav = academic ? '' : `<nav class="section-nav" aria-label="On this page">${[['#research-statement','Research statement'],['#research','Large scale fabrication'],['#other-papers','Other papers'],['#robotics','Robotics R&D'],['#art','Art projects']].map(([href,label]) => link(href,label)).join('\n')}</nav>`;
    const paperSections = groups.map(group => `<section id="${group.id}" aria-labelledby="${group.id}-title"><h2 id="${group.id}-title">${escape(group.title)}</h2>${academic && group.id === 'other-publications' ? '<span id="other-papers" aria-hidden="true"></span>' : ''}${group.papers.map((paper,index) => (!academic && group.id === 'research' && index === 2 ? thesisBlock : '')+renderPaper(paper)).join('\n')}</section>`).join('\n');
    const academicArt = (view.artProjectIds || []).map(id => {
      const project = data.projects.find(project => project.id === id);
      if (!project) throw new Error('Missing academic art project: ' + id);
      return project;
    });
    const projectSections = academic
      ? (academicArt.length ? `<section id="art" aria-labelledby="art-title"><h2 id="art-title">Art</h2>${academicArt.map(project => renderPaper(project,true)).join('\n')}</section>` : '')
      : `<section id="robotics" aria-labelledby="robotics-title"><h2 id="robotics-title">Robotics R&amp;D</h2>${renderPaper(data.projects[0],true)}</section><section id="art" aria-labelledby="art-title"><h2 id="art-title">art projects</h2>${data.projects.slice(1).map(project => renderPaper(project,true)).join('\n')}</section>`;
    const personId = absolute('#robert-kovacs');
    const schema = {'@context':'https://schema.org','@graph':[
      {'@type':'Person','@id':personId,name:person.name,...(!academic ? {honorificPrefix:person.honorific} : {}),alternateName:'Róbert Kovács',description:statementText,...(siteUrl ? {url:canonical} : {}),image:resource(person.portrait.local),email:'mailto:'+person.email,jobTitle:person.role,worksFor:{'@type':'CollegeOrUniversity',name:person.affiliation,url:'https://www.fu-berlin.de/'},alumniOf:{'@type':'CollegeOrUniversity',name:'Hasso Plattner Institute'},knowsAbout:['Human-computer interaction','Robotics','Personal fabrication','Haptics'],sameAs:person.profiles.filter(profile => profile.label !== 'CV').map(profile => profile.url)},
      {'@type':'ProfilePage','@id':pageAbsolute('#website'),...(siteUrl ? {url:canonical} : {}),name:view.title,inLanguage:'en',mainEntity:{'@id':personId},hasPart:publications.map(paper => ({'@id':pageAbsolute('#'+paper.id)}))},
      ...publications.map(paper => ({'@type':'ScholarlyArticle','@id':pageAbsolute('#'+paper.id),headline:paper.title,name:paper.title,datePublished:String(paper.year),author:paper.authors.split(/,\s*(?:and\s+)?/).map(name => ({'@type':'Person',name:name.replace(/^and /,'').trim()})),abstract:paper.description,url:paper.publication || paper.project,isPartOf:{'@type':'CreativeWork',name:paper.venue},encoding:{'@type':'MediaObject',contentUrl:resource(paper.pdf),encodingFormat:'application/pdf'},...(paper.publication?.includes('/doi/') ? {identifier:{'@type':'PropertyValue',propertyID:'DOI',value:paper.publication.split('/doi/')[1]}} : {}),...(paper.award ? {award:paper.award} : {})})),
      {'@type':'Thesis',name:data.thesis.title,author:{'@id':personId},url:data.thesis.doi,encoding:{'@type':'MediaObject',contentUrl:resource(thesis),encodingFormat:'application/pdf'}}
    ]};
    const html = `<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(view.title)}</title>
  <meta name="description" content="${escape(view.description)}">
  <meta name="robots" content="${route.audience === plan.defaultPage ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
  <meta name="theme-color" content="#8b2346">
  ${canonical ? `<link rel="canonical" href="${escape(canonical)}">` : ''}
  <meta property="og:type" content="profile"><meta property="og:title" content="${escape(view.title)}"><meta property="og:description" content="${escape(view.description)}"><meta property="og:locale" content="en_US">
  ${siteUrl ? `<meta property="og:url" content="${escape(canonical)}"><meta property="og:image" content="${escape(resource(person.portrait.local))}">` : ''}
  <meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escape(view.title)}"><meta name="twitter:description" content="${escape(view.description)}">
  ${siteUrl ? `<meta name="twitter:image" content="${escape(resource(person.portrait.local))}">` : ''}
  <link rel="icon" type="image/x-icon" sizes="32x32" href="${local('assets/favicon.ico')}">
  <link rel="icon" type="image/svg+xml" sizes="any" href="${local('assets/favicon-adaptive.svg')}">
  <link rel="stylesheet" href="${local('assets/styles.css')}">
  <link rel="alternate" type="text/plain" title="AI-readable overview" href="llms.txt">
  <link rel="alternate" type="application/json" title="Publication data" href="publications.json">
  ${data.showCitationCount ? `<link rel="alternate" type="application/json" title="Google Scholar citation total" href="${local('citations.json')}">` : ''}
  ${analytics ? `<script defer src="${local('assets/analytics.js')}" data-measurement-id="${escape(analytics.measurementId)}" data-hosts="${escape(analytics.hosts.join(','))}"></script>` : ''}
  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>
</head><body class="audience-${route.audience}">
<a class="skip-link" href="#research">Skip to publications</a>
<main id="top">
  <header class="profile profile-${route.audience}" id="contact">
    <div class="portrait">${image(person.portrait,'Robert Kovacs',true)}</div>
    <div>
      ${academic ? '' : `<p class="eyebrow">${escape(person.honorific)}</p>`}
      <h1>Robert Kovacs</h1>
      ${academic ? '' : '<p class="topics">HCI · Robotics · Fabrication · Haptics</p>'}
      <p class="profile-bio">${inline(view.bio,view.bioLinks)}</p>
      ${academic ? thesisOpener : ''}
      <nav class="profile-links" aria-label="Professional profiles">${profileLinks.join('\n')}</nav>
      ${academic ? '' : `<p class="email">${link('mailto:'+person.email,person.email)}</p>`}
    </div>
  </header>
  ${sectionNav}
  ${mission}
  ${paperSections}
  ${projectSections}
</main>
<footer class="site-footer"><div class="footer-inner"><p>© 2026 Robert Kovacs</p><nav class="footer-links" aria-label="Footer">${link(route.path+'llms.txt','Text overview')}${link('#top','Back to top')}${analytics ? '<button type="button" class="analytics-settings" id="analytics-settings" hidden>Analytics settings</button>' : ''}</nav></div></footer>
${analytics ? `<aside class="analytics-consent" id="analytics-consent" aria-labelledby="analytics-consent-title" aria-describedby="analytics-consent-description" hidden>
  <div class="analytics-consent-copy"><h2 id="analytics-consent-title">Site analytics</h2><p id="analytics-consent-description">Allow Google Analytics to measure visits and interactions? Google receives usage data and stores analytics cookies on your device. You can change your choice anytime in Analytics settings.</p>${link('https://policies.google.com/technologies/partner-sites','How Google uses this data')}</div>
  <div class="analytics-consent-actions"><button type="button" id="analytics-reject">Reject</button><button type="button" id="analytics-accept">Accept analytics</button></div>
</aside>` : ''}
</body></html>
`.replace(/[\t ]+$/gm,'');

    const numberingText = academic ? `CHI/UIST full papers are numbered from ${groups[0].papers.length} to 1; other publications are numbered separately from ${groups[1].papers.length} to 1.` : `Paper numbers descend from ${publications.length} to 1 in page order.`;
    const overview = `# ${person.name}\n\n> ${view.description}\n\n## Contact and background\n\n${view.bio}\n\n- Email: ${person.email}\n- Affiliation: ${person.affiliationUrl}\n${person.profiles.map(profile => '- ['+profile.label+']('+(profile.label === 'CV' ? resource(view.cv || cv) : profile.url)+')').join('\n')}\n- PhD Thesis: [${data.thesis.title}](${resource(thesis)}); [DOI](${data.thesis.doi}).\n\n## ${academic ? view.mission.title : view.researchStatement.title}\n\n${statementText}\n\n## Resources\n\n- [Complete page content](${resource(route.path+'llms-full.txt')}): Project summaries, authors, venues, awards, and links.\n- [Publications JSON](${resource(route.path+'publications.json')}): Publication metadata, including complete original descriptions.\n\nThis page is the ${route.audience} version. Source publication content was imported from ${data.source} on ${data.imported}. ${numberingText}\n`;
    const paperText = paper => ['### '+(Number.isInteger(paper.number) ? '['+paper.number+'] ' : '')+paper.title,'',paper.authors,paper.venue,'',paper.summary || paper.description,paper.award ? '\nAward: '+paper.award : '',paper.pdf ? 'PDF: '+resource(paper.pdf) : '',paper.project ? 'Project: '+paper.project : '',paper.publication ? 'Publication: '+paper.publication : '',paper.video ? 'Video: '+paper.video : '',...(paper.patents || []).map(patent => patent.label+': '+patent.url),''].join('\n');
    const fullText = overview+(data.showCitationCount ? `\n## Citation total\n\nGoogle Scholar: ${citationCount} citations. Last successful refresh: ${citationDate}.\n` : '')+groups.map(group => '\n## '+group.title+'\n\n'+group.papers.map(paperText).join('\n')).join('')+(academic ? (academicArt.length ? '\n## Art\n\n'+academicArt.map(paperText).join('\n') : '') : '\n## Robotics R&D\n\n'+paperText(data.projects[0])+'\n## Art projects\n\n'+data.projects.slice(1).map(paperText).join('\n'));
    const exported = publications.map(paper => ({...paper,pdf:local(paper.pdf),image:{...paper.image,local:local(paper.image.local),...(paper.image.smallLocal ? {smallLocal:local(paper.image.smallLocal)} : {})}}));
    files[route.path+'index.html'] = html;
    files[route.path+'llms.txt'] = overview;
    files[route.path+'llms-full.txt'] = fullText.trimEnd()+'\n';
    files[route.path+'publications.json'] = JSON.stringify({name:person.name,audience:route.audience,source:data.source,imported:data.imported,publications:exported},null,2)+'\n';
    if (route.audience === plan.defaultPage) {
      const rootText = text => text.replace(/\]\(\.\.\//g,'](').replace(/^(PDF: )\.\.\//gm,'$1');
      files['llms.txt'] = rootText(overview);
      files['llms-full.txt'] = rootText(fullText).trimEnd()+'\n';
      files['publications.json'] = JSON.stringify({name:person.name,audience:route.audience,source:data.source,imported:data.imported,publications},null,2)+'\n';
    }
    pages.push({route,html,schema,publications});
  }

  files['index.html'] = renderRootRedirect(plan.defaultPage,siteUrl);
  files['robots.txt'] = 'User-agent: *\nAllow: /\n'+(siteUrl ? '\nSitemap: '+absolute('sitemap.xml')+'\n' : '');
  if (siteUrl) {
    const canonicalPaths = [plan.redirectPath];
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${canonicalPaths.map(value => '<url><loc>'+escape(absolute(value))+'</loc></url>').join('')}</urlset>\n`;
  } else {
    for (const file of ['sitemap.xml','dist/sitemap.xml']) await fs.unlink(path.join(root,file)).catch(error => {if (error.code !== 'ENOENT') throw error;});
  }
  for (const [file,contents] of Object.entries(files)) {
    for (const output of [file,'dist/'+file]) {
      await fs.mkdir(path.dirname(path.join(root,output)),{recursive:true});
      await fs.writeFile(path.join(root,output),contents);
    }
  }
  await fs.cp(path.join(root,'assets'),path.join(root,'dist/assets'),{recursive:true});
  await fs.writeFile(path.join(root,'dist/.nojekyll'),'');
  console.log(`Built two versions, /academia/ and /industry/, with the root redirecting to /${plan.defaultPage}/. ${siteUrl ? 'URL: '+siteUrl : 'Local preview without canonical URLs.'}`);
  return {data,pages,siteUrl,plan};
}

export const result = await build();
