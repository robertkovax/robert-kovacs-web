import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
const data = JSON.parse(await fs.readFile(path.join(root, 'content/site.json'), 'utf8'));
const text = await fs.readFile(path.join(root, 'llms-full.txt'), 'utf8');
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
