import fs from 'node:fs/promises';
import { refreshCitationSnapshot } from './citations.mjs';

const siteFile = new URL('../content/site.json', import.meta.url);
const snapshotFile = new URL('../content/citations.json', import.meta.url);
const data = JSON.parse(await fs.readFile(siteFile, 'utf8'));
const profileUrl = data.person.profiles.find(profile => profile.label === 'scholar')?.url;
if (!profileUrl) throw new Error('The site needs a Google Scholar profile URL.');
const previous = JSON.parse(await fs.readFile(snapshotFile, 'utf8'));
const configuredUrl = process.env.SITE_URL || data.siteUrl;
let publishedUrl;
if (configuredUrl) {
  const base = new URL(configuredUrl).href.replace(/\/?$/, '/');
  publishedUrl = new URL('citations.json', base).href;
}
const { snapshot, refreshed } = await refreshCitationSnapshot({ previous, profileUrl, publishedUrl });
await fs.writeFile(snapshotFile, JSON.stringify(snapshot, null, 2) + '\n');
console.log(`${refreshed ? 'Updated' : 'Retained'} Google Scholar citations: ${snapshot.total} (last successful refresh ${snapshot.updatedAt}).`);
