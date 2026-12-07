import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createSitePlan, isChiUistFullPaper, publicationGroups, renderRootRedirect } from '../scripts/site-structure.mjs';
const data = JSON.parse(await fs.readFile(new URL('../content/site.json',import.meta.url),'utf8'));

test('switches the root redirect while keeping only two content pages', () => {
  for (const audience of ['academia','industry']) {
    const plan = createSitePlan(data,audience);
    assert.equal(plan.redirectPath,audience+'/');
    assert.deepEqual(plan.routes,[{path:'academia/',audience:'academia'},{path:'industry/',audience:'industry'}]);
  }
  assert.throws(() => createSitePlan(data,'unknown'));
});

test('root redirect preserves project anchors and query strings on web and local files', () => {
  for (const audience of ['academia','industry']) {
    const html = renderRootRedirect(audience,'https://example.com/portfolio/');
    assert(html.includes('http-equiv="refresh" content="0;url='+audience+'/"'));
    assert(html.includes('href="https://example.com/portfolio/'+audience+'/"'));
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    for (const protocol of ['https:','file:']) {
      let destination;
      vm.runInNewContext(script,{location:{protocol,search:'?from=cv',hash:'#trussfab',replace(value){destination=value;}}});
      assert.equal(destination,audience+'/'+(protocol === 'file:' ? 'index.html' : '')+'?from=cv#trussfab');
    }
  }
  assert.throws(() => renderRootRedirect('https://other.example'));
});

test('distinguishes CHI/UIST full papers from the CHI note and other venues', () => {
  assert(isChiUistFullPaper(data.publications.find(paper => paper.id === 'packer')));
  for (const id of ['level-ups','formfab','plc-guard']) assert(!isChiUistFullPaper(data.publications.find(paper => paper.id === id)));
  const {groups,publications} = publicationGroups(data,'academia');
  assert.deepEqual(groups.map(group => group.papers.length),[20,3]);
  assert.equal(new Set(publications.map(paper => paper.id)).size,23);
  assert.deepEqual(groups[0].papers.map(paper => paper.number),Array.from({length:20},(_,index)=>20-index));
  assert.deepEqual(groups[1].papers.map(paper => paper.number),[3,2,1]);
});

test('academic summaries do not overwrite full descriptions or the industry version', () => {
  const original = JSON.stringify(data);
  const academic = publicationGroups(data,'academia',{'5dof-laser-cutting':'A short academic summary.'});
  const industry = publicationGroups(data,'industry');
  const source = data.publications.find(paper => paper.id === '5dof-laser-cutting');
  const academicPaper = academic.publications.find(paper => paper.id === source.id);
  const industryPaper = industry.publications.find(paper => paper.id === source.id);
  assert.equal(academicPaper.summary,'A short academic summary.');
  assert.equal(academicPaper.description,source.description);
  assert.equal(industryPaper.summary,undefined);
  assert.equal(industryPaper.description,source.description);
  assert.equal(JSON.stringify(data),original);
});
