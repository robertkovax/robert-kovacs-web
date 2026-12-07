import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createSitePlan, isChiUistFullPaper } from './site-structure.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const data = JSON.parse(await fs.readFile(path.join(root,'content/site.json'),'utf8'));
const views = Object.fromEntries(await Promise.all(['academia','industry'].map(async name => [name,JSON.parse(await fs.readFile(path.join(root,'content',name+'.json'),'utf8'))])));
const plan = createSitePlan(data);
const configuredUrl = process.env.SITE_URL || data.siteUrl;
const siteUrl = configuredUrl ? new URL(configuredUrl).href.replace(/\/?$/,'/') : '';
const paperIds = new Set(data.publications.map(paper => paper.id));
const idsByFile = new Map();
const rendered = new Map();
const decode = value => value.replace(/&amp;/g,'&');

assert.equal(data.publications.length,23,'All 23 publications should remain in the source');
assert.equal(data.projects.length,3,'Industry and art projects should be preserved');
for (const route of plan.routes) {
  const file = route.path+'index.html';
  const html = await fs.readFile(path.join(root,file),'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size,ids.length,'Duplicate HTML IDs in '+file);
  assert.equal((html.match(/<h1(?:\s|>)/g) || []).length,1,'Expected one page heading in '+file);
  idsByFile.set(path.resolve(root,file),new Set(ids));
  rendered.set(file,html);
}

async function checkLocalLink(file,href) {
  href = decode(href);
  if (/^(?:https?:|mailto:)/.test(href)) return;
  assert(!href.startsWith('/'),'Use relative paths for GitHub project Pages: '+href);
  const [pathname,fragment] = href.split('#');
  let destination = pathname ? path.resolve(root,path.dirname(file),decodeURIComponent(pathname.split('?')[0])) : path.resolve(root,file);
  assert(destination.startsWith(root),'Local link leaves the website: '+href);
  const stats = await fs.stat(destination);
  if (stats.isDirectory()) destination = path.join(destination,'index.html');
  await fs.access(destination);
  if (fragment) assert(idsByFile.get(destination)?.has(fragment),'Broken anchor in '+file+': '+href);
}

for (const route of plan.routes) {
  const file = route.path+'index.html';
  const html = rendered.get(file);
  const view = views[route.audience];
  const academic = route.audience === 'academia';
  const text = await fs.readFile(path.join(root,route.path+'llms-full.txt'),'utf8');
  const exported = JSON.parse(await fs.readFile(path.join(root,route.path+'publications.json'),'utf8'));
  const articles = [...html.matchAll(/<article\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(match => ({id:match[1],html:match[2]}));
  const papers = articles.filter(article => paperIds.has(article.id));
  assert.equal(papers.length,23,'Missing publication in '+file);
  assert.equal(new Set(papers.map(paper => paper.id)).size,23,'Duplicate publication in '+file);
  const expectedNumbers = academic ? [...Array.from({length:20},(_,index)=>20-index),3,2,1] : Array.from({length:23},(_,index)=>23-index);
  assert.deepEqual(papers.map(paper => Number(paper.html.match(/class="paper-number">\[(\d+)\]/)?.[1])),expectedNumbers,'Incorrect publication numbering in '+file);
  assert.deepEqual(exported.publications.map(paper => paper.number),expectedNumbers,'JSON numbering differs from '+file);
  assert.deepEqual(exported.publications.map(paper => paper.id),papers.map(paper => paper.id),'JSON order differs from '+file);
  assert.equal(exported.audience,route.audience,'Incorrect exported audience');
  for (const paper of exported.publications) {
    const source = data.publications.find(item => item.id === paper.id);
    assert.equal(paper.description,source.description,'Complete original description should remain in JSON: '+paper.id);
    assert.equal(paper.sourceNumber,source.number,'Original publication number should be preserved');
    assert(text.includes(view.paperSummaries[paper.id] || source.description),'Missing readable project text in '+file+': '+paper.id);
    await checkLocalLink(route.path+'publications.json',paper.pdf);
    await checkLocalLink(route.path+'publications.json',paper.image.local);
  }
  assert.equal(/rel="canonical"/.test(html),Boolean(siteUrl),'Canonical publishing configuration in '+file);
  if (siteUrl) {
    const expected = new URL(route.path,siteUrl).href;
    assert(html.includes('rel="canonical" href="'+expected+'"'),'Incorrect canonical URL in '+file);
  }
  const footer = html.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert(!/href="(?:\.\.\/)?(?:academia|industry)\/"/.test(footer),'Footer should not link between versions');
  if (route.audience !== plan.defaultPage) assert(html.includes('name="robots" content="noindex, follow"'),'The alternate version should remain unlisted');
  for (const [,href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) await checkLocalLink(file,href);
  for (const [,tag] of html.matchAll(/(<img\b[^>]*>)/g)) {
    assert(/alt="[^"]+"/.test(tag),'Image needs alt text in '+file);
    assert(/width="\d+"/.test(tag) && /height="\d+"/.test(tag),'Image needs dimensions in '+file);
  }
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema['@graph'].filter(item => item['@type'] === 'ScholarlyArticle').length,23,'Structured publication coverage in '+file);
  const runtimeScripts = [...html.matchAll(/<script\b(?! type="application\/ld\+json")[^>]*>/g)].map(match => match[0]);
  assert.equal(runtimeScripts.length,data.analytics?.measurementId ? 1 : 0,'Only optional analytics JavaScript should run in '+file);
  if (data.analytics?.measurementId) {
    assert(runtimeScripts[0].includes('defer src="../assets/analytics.js"'),'Analytics should use the local deferred consent script');
    assert(runtimeScripts[0].includes('data-measurement-id="'+data.analytics.measurementId+'"'),'Incorrect GA4 measurement ID');
    assert(!html.includes('src="https://www.googletagmanager.com/'),'Google tags must wait for analytics consent');
    assert(/id="analytics-consent"[^>]*hidden/.test(html),'Consent controls should remain hidden when JavaScript is unavailable');
    assert(html.includes('id="analytics-settings" hidden'),'Analytics preferences should be accessible from the footer');
  }
  assert(!/freight\.cargo|static\.cargo/.test(html),'Images should be local');
  assert(!/assets\/images\/airforce-(?:demo|award)/.test(html),'Standalone award photos should stay removed');
  const airforce = papers.find(paper => paper.id === 'airforce');
  assert.equal((airforce.html.match(/class="award"/g) || []).length,2,'AirForce should have two individual award badges');
  assert(!airforce.html.includes('Detroit'),'Award location details should stay removed');
  assert(html.includes('>Google Scholar'+(data.showCitationCount ? ' ('+new Intl.NumberFormat('en-US').format(JSON.parse(await fs.readFile(path.join(root,'citations.json'),'utf8')).total)+')' : '')+'</a>'),'Scholar label does not match the citation visibility setting');

  if (academic) {
    assert(!/href="(?:\.\.\/)?industry\//.test(html),'The academic page should not advertise the industry version');
    const mainSection = html.match(/<section id="research"[\s\S]*?<\/section>/)[0];
    const otherSection = html.match(/<section id="other-publications"[\s\S]*?<\/section>/)[0];
    const mainIds = [...mainSection.matchAll(/<article\b[^>]*id="([^"]+)"/g)].map(match => match[1]);
    const otherIds = [...otherSection.matchAll(/<article\b[^>]*id="([^"]+)"/g)].map(match => match[1]);
    assert.equal(mainIds.length,20,'Academic list should have 20 CHI/UIST full papers');
    assert(mainIds.every(id => isChiUistFullPaper(data.publications.find(paper => paper.id === id))),'Non-full paper in the CHI/UIST list');
    assert.deepEqual(new Set(otherIds),new Set(['formfab','level-ups','plc-guard']),'Other publications should contain the remaining three papers');
    assert(exported.publications.slice(0,20).every((paper,index,all) => index === 0 || all[index-1].year >= paper.year),'Academic papers should be newest first');
    const academicArtIds = view.artProjectIds || [];
    assert.equal(articles.length,23+academicArtIds.length,'Academic page should show its publications and selected art projects');
    assert.deepEqual(articles.filter(article => !paperIds.has(article.id)).map(article => article.id),academicArtIds,'Academic art selection differs from the content configuration');
    for (const project of articles.filter(article => !paperIds.has(article.id))) {
      assert(!project.html.includes('class="paper-number"'),'Academic art projects should remain unnumbered');
      assert(text.includes(data.projects.find(item => item.id === project.id).description),'Academic art description should appear in the text export');
    }
    if (academicArtIds.length) assert(html.indexOf('<section id="art"') > html.indexOf('<section id="other-publications"'),'Art should appear below all publications');
    assert(!/class="(?:eyebrow|topics|section-nav|statement-layout|statement-photo|thesis)"/.test(html),'Academic page should have a compact opener and no old category navigation or thesis block');
    const header = html.match(/<header[\s\S]*?<\/header>/)[0];
    assert(header.includes('Volker Roth'),'Academic bio should name Volker Roth');
    assert(header.includes('class="profile-thesis"'),'Thesis links should appear in the opener');
    assert(/class="profile-links"[^>]*>[\s\S]*href="mailto:[^"]+"[^>]*>email<\/a>[\s\S]*?<\/nav>/.test(header),'Email should be in the professional links row');
    const mission = html.match(/<section id="mission"[\s\S]*?<\/section>/)[0];
    assert.equal((mission.match(/<p\b/g) || []).length,1,'Mission should be one paragraph');
    assert(mission.includes('<h2 id="mission-title">mission</h2>'),'Mission title should be mission');
    assert(!/<img\b/.test(mission),'Academic mission should be text only');
    for (const name of ['TrussFab','AirTied','TrussFormer','AirForce','Trusscillator']) assert(mission.includes('href="#'+name.toLowerCase()+'"'),'Mission project link is missing: '+name);
    for (const id of Object.keys(view.paperSummaries)) {
      const paper = papers.find(paper => paper.id === id);
      const visibleText = view.paperSummaries[id].replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
      assert(paper.html.includes(visibleText),'Academic abstract should use its short summary: '+id);
      assert(view.paperSummaries[id].length < 230,'Academic summary is too long: '+id);
    }
  } else {
    assert.equal(articles.length,26,'Industry page should retain all papers and three projects');
    assert.deepEqual(papers.slice(0,6).map(paper => paper.id),['airforce','airtied','trusscillator','trussformer','trussfab','protopiper'],'Industry fabrication order');
    assert(html.includes('class="thesis"') && html.includes('class="statement-layout"'),'Industry page should retain its existing layout');
    for (const project of data.projects) assert(articles.some(article => article.id === project.id),'Missing industry project: '+project.id);
    for (const project of articles.filter(article => !paperIds.has(article.id))) assert(!project.html.includes('class="paper-number"'),'Industry and art projects should remain unnumbered');
  }
  for (const name of ['index.html','llms.txt','llms-full.txt','publications.json']) assert.equal(await fs.readFile(path.join(root,route.path+name),'utf8'),await fs.readFile(path.join(root,'dist',route.path+name),'utf8'),'Deployment differs from local page: '+route.path+name);
}

const rootHtml = await fs.readFile(path.join(root,'index.html'),'utf8');
assert(rootHtml.includes('http-equiv="refresh" content="0;url='+plan.redirectPath+'"'),'Root should immediately open the default version');
assert(!/<article\b|<main\b/.test(rootHtml),'Root should be a redirect, not a third content page');
assert(rootHtml.includes('location.replace(target + location.search + location.hash)'),'Root redirect should preserve queries and project anchors');
await checkLocalLink('index.html',plan.redirectPath+'index.html');
assert.equal(rootHtml,await fs.readFile(path.join(root,'dist/index.html'),'utf8'),'Deployed root redirect differs from local redirect');
const rootPublications = JSON.parse(await fs.readFile(path.join(root,'publications.json'),'utf8'));
const defaultPublications = JSON.parse(await fs.readFile(path.join(root,plan.redirectPath+'publications.json'),'utf8'));
assert.equal(rootPublications.audience,plan.defaultPage,'Root publication data should describe the default version');
assert.deepEqual(rootPublications.publications.map(paper => paper.id),defaultPublications.publications.map(paper => paper.id),'Root publication data order differs from the default version');
for (const paper of rootPublications.publications) {
  await checkLocalLink('publications.json',paper.pdf);
  await checkLocalLink('publications.json',paper.image.local);
}
for (const name of ['llms.txt','llms-full.txt','publications.json']) {
  const contents = await fs.readFile(path.join(root,name),'utf8');
  assert.equal(contents,await fs.readFile(path.join(root,'dist',name),'utf8'),'Root data deployment parity: '+name);
  if (name.endsWith('.txt')) {
    for (const [,href] of contents.matchAll(/\]\(([^)]+)\)/g)) await checkLocalLink(name,href);
    if (plan.defaultPage === 'academia') assert(!/\]\([^)]*industry\//.test(contents),'Academic root data should not advertise the industry version');
  }
}
assert.deepEqual(JSON.parse(await fs.readFile(path.join(root,'citations.json'),'utf8')),JSON.parse(await fs.readFile(path.join(root,'content/citations.json'),'utf8')),'Citation background data should be preserved');
assert.equal(await fs.readFile(path.join(root,'citations.json'),'utf8'),await fs.readFile(path.join(root,'dist/citations.json'),'utf8'),'Citation deployment parity');
if (data.analytics?.measurementId) assert.equal(await fs.readFile(path.join(root,'assets/analytics.js'),'utf8'),await fs.readFile(path.join(root,'dist/assets/analytics.js'),'utf8'),'Analytics script deployment parity');
if (siteUrl) {
  const sitemap = await fs.readFile(path.join(root,'sitemap.xml'),'utf8');
  assert(sitemap.includes('<loc>'+new URL(plan.redirectPath,siteUrl).href+'</loc>'),'Sitemap needs the default content page');
  assert(!sitemap.includes('<loc>'+new URL((plan.defaultPage === 'academia' ? 'industry' : 'academia')+'/',siteUrl).href+'</loc>'),'The alternate version should not appear in the sitemap');
  assert(rootHtml.includes('rel="canonical" href="'+new URL(plan.redirectPath,siteUrl).href+'"'),'Root redirect canonical target');
}
console.log('Passed: root redirect, two content versions, unlisted alternate version, 20 + 3 academic paper split, mission and opener, preserved industry content, all links and local resources, structured data, and deployment parity.');
