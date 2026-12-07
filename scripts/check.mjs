import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
const data = JSON.parse(await fs.readFile(path.join(root, 'content/site.json'), 'utf8'));
const text = await fs.readFile(path.join(root, 'llms-full.txt'), 'utf8');
const citations = JSON.parse(await fs.readFile(path.join(root, 'citations.json'), 'utf8'));
assert.deepEqual(citations, JSON.parse(await fs.readFile(path.join(root, 'content/citations.json'), 'utf8')), 'Published citation data differs from the saved snapshot');
assert(html.includes('>Google Scholar (' + new Intl.NumberFormat('en-US').format(citations.total) + ')</a>'), 'Scholar link should show the saved citation total');
assert.equal(await fs.readFile(path.join(root, 'dist/citations.json'), 'utf8'), await fs.readFile(path.join(root, 'citations.json'), 'utf8'), 'Deployed citation data differs from local citation data');
const publicUrl = globalThis.process?.env?.SITE_URL || data.siteUrl;
assert.equal(/rel="canonical"/.test(html), Boolean(publicUrl), 'Canonical URL should match publishing configuration');
if (publicUrl) {
  const expected = new URL(publicUrl).href.replace(/\/?$/, '/');
  assert(html.includes('rel="canonical" href="' + expected + '"'), 'Incorrect canonical URL');
  assert((await fs.readFile(path.join(root, 'sitemap.xml'), 'utf8')).includes('<loc>' + expected + '</loc>'), 'Incorrect sitemap URL');
}
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length, 'Duplicate HTML IDs');
assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, 'Expected one page heading');
assert.equal(data.publications.length, 23, 'All 23 source publications should be preserved');
assert.equal(data.projects.length, 3, 'LEROSH and both art projects should be preserved');
const articles = [...html.matchAll(/<article\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(match => ({ id: match[1], html: match[2] }));
const paperIds = new Set(data.publications.map(paper => paper.id));
const papers = articles.filter(article => paperIds.has(article.id));
assert.equal(papers.length, data.publications.length, 'Every publication should appear once');
assert.equal(new Set(papers.map(paper => paper.id)).size, papers.length, 'Duplicate publication');
assert.deepEqual(papers.slice(0, 6).map(paper => paper.id), ['airforce', 'airtied', 'trusscillator', 'trussformer', 'trussfab', 'protopiper'], 'Large scale fabrication paper order');
assert.deepEqual(papers.map(paper => Number(paper.html.match(/class="paper-number">\[(\d+)\]/)?.[1])), Array.from({ length: papers.length }, (_, index) => papers.length - index), 'Paper numbers should descend continuously');
for (const project of articles.filter(article => !paperIds.has(article.id))) assert(!project.html.includes('class="paper-number"'), 'Projects and art should not be numbered');
const exportedPapers = JSON.parse(await fs.readFile(path.join(root, 'publications.json'), 'utf8')).publications;
assert.deepEqual(exportedPapers.map(paper => paper.id), papers.map(paper => paper.id), 'Publication JSON order differs from the homepage');
assert(exportedPapers.slice(6).every((paper, index, others) => index === 0 || others[index - 1].year >= paper.year), 'Other papers should be newest first');
assert(!ids.includes('news'), 'Standalone award news section should be removed');
assert(!/assets\/images\/airforce-(?:demo|award)/.test(html), 'Award photos should not appear');
const airforce = papers.find(paper => paper.id === 'airforce');
assert(airforce.html.includes('Best Demo Award at UIST'), 'AirForce should include the demo award');
for (const paper of [...data.publications, ...data.projects]) {
  assert(ids.includes(paper.id), 'Missing article: ' + paper.id);
  assert(text.includes(paper.description), 'Missing complete description: ' + paper.id);
  assert(paper.authors?.includes('Robert Kovacs') || paper.id === 'lerosh', 'Check authors: ' + paper.id);
  assert(paper.project || paper.publication || paper.video, 'Missing external resource: ' + paper.id);
  if (paper.number) assert(paper.description.length > 50 && paper.authors.length < 450, 'Check content split: ' + paper.id);
}
for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  if (href.startsWith('#')) { assert(ids.includes(href.slice(1)), 'Broken anchor: ' + href); continue; }
  if (/^(?:https?:|mailto:)/.test(href)) continue;
  assert(!href.startsWith('/'), 'Use relative paths for GitHub project Pages: ' + href);
  await fs.access(path.join(root, href));
}
for (const image of html.matchAll(/<img\b[^>]*>/g)) {
  assert(/alt="[^"]+"/.test(image[0]), 'Image needs useful alt text');
  assert(/width="\d+"/.test(image[0]) && /height="\d+"/.test(image[0]), 'Image needs dimensions');
  const candidates = image[0].match(/srcset="([^"]+)"/)?.[1].split(',').map(s => s.trim().split(/\s+/)) || [];
  assert.equal(new Set(candidates.map(c => c[1])).size, candidates.length, 'Duplicate responsive image sizes');
  for (const [file] of candidates) await fs.access(path.join(root, file));
}
const structured = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(structured['@graph'].filter(item => item['@type'] === 'ScholarlyArticle').length, 23);
assert(!/<script(?! type="application\/ld\+json")/.test(html), 'Homepage should work without runtime JavaScript');
assert(!/freight\.cargo|static\.cargo/.test(html), 'Homepage images should be local');
const distributed = await fs.readFile(path.join(root, 'dist/index.html'), 'utf8');
assert.equal(distributed, html, 'Deployment HTML differs from local HTML');
console.log('Passed: content completeness, all local assets and anchors, image accessibility, structured data, JavaScript-free rendering, and deployment parity.');
