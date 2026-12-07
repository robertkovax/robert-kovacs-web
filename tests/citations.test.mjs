import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCitationTotal, refreshCitationSnapshot, validateCitationSnapshot } from '../scripts/citations.mjs';

const profileUrl = 'https://scholar.google.de/citations?user=_fbToAsAAAAJ&hl=en';
const publishedUrl = 'https://example.com/portfolio/citations.json';
const now = new Date('2026-12-07T08:00:00Z');
const previous = { profileId: '_fbToAsAAAAJ', total: 2100, updatedAt: '2026-12-05T08:00:00Z', source: profileUrl };
const profile = (all = '2,120', recent = '984') => `<table id="gsc_rsb_st"><thead><tr><th></th><th>All</th><th>Since 2021</th></tr></thead><tbody><tr><td><a>Citations</a></td><td class="gsc_rsb_std">${all}</td><td class="gsc_rsb_std">${recent}</td></tr><tr><td>h-index</td><td>22</td></tr></tbody></table>`;
const htmlResponse = html => new Response(html, { status: 200 });
const options = { previous, profileUrl, publishedUrl, now, warn() {} };

test('reads all-time citations rather than recent citations or h-index', () => {
  assert.equal(parseCitationTotal(profile()), 2120);
  assert.equal(parseCitationTotal(profile('2&nbsp;120')), 2120);
  assert.equal(parseCitationTotal(profile('0')), 0);
});

test('rejects CAPTCHA and changed pages instead of displaying a false zero', () => {
  assert.throws(() => parseCitationTotal('<html>Please complete this CAPTCHA</html>'));
  assert.throws(() => parseCitationTotal('<table id="gsc_rsb_st"><tr><td>h-index</td><td>22</td></tr></table>'));
  for (const invalid of ['', 'N/A', '-2', '2,12', '2.5', 'Infinity']) assert.throws(() => parseCitationTotal(profile(invalid)));
});

test('rejects snapshots from another profile, invalid totals, and future dates', () => {
  assert.throws(() => validateCitationSnapshot({ ...previous, profileId: 'other' }, profileUrl, now));
  assert.throws(() => validateCitationSnapshot({ ...previous, total: -1 }, profileUrl, now));
  assert.throws(() => validateCitationSnapshot({ ...previous, updatedAt: 'invalid' }, profileUrl, now));
  assert.throws(() => validateCitationSnapshot({ ...previous, updatedAt: '2027-01-01T00:00:00Z' }, profileUrl, now));
});

test('preserves the latest published count and its date when Scholar blocks CI', async () => {
  const published = { ...previous, total: 2120, updatedAt: '2026-12-06T08:00:00Z' };
  const result = await refreshCitationSnapshot({ ...options, fetchImpl: async url => url === publishedUrl ? Response.json(published) : new Response('', { status: 403 }) });
  assert.equal(result.refreshed, false);
  assert.equal(result.snapshot.total, 2120);
  assert.equal(result.snapshot.updatedAt, '2026-12-06T08:00:00.000Z');
});

test('accepts a genuine decrease in the total after a successful refresh', async () => {
  const result = await refreshCitationSnapshot({ ...options, fetchImpl: async url => url === publishedUrl ? Response.json(previous) : htmlResponse(profile('2,099')) });
  assert.equal(result.refreshed, true);
  assert.equal(result.snapshot.total, 2099);
  assert.equal(result.snapshot.updatedAt, now.toISOString());
});

test('uses the committed fallback when the published snapshot and Scholar are unavailable', async () => {
  const result = await refreshCitationSnapshot({ ...options, fetchImpl: async () => { throw new Error('timeout'); } });
  assert.equal(result.refreshed, false);
  assert.equal(result.snapshot.total, previous.total);
  assert.equal(result.snapshot.updatedAt, '2026-12-05T08:00:00.000Z');
});

test('ignores a mismatched published profile and a malformed Scholar response', async () => {
  const result = await refreshCitationSnapshot({ ...options, fetchImpl: async url => url === publishedUrl ? Response.json({ ...previous, profileId: 'other', total: 99999 }) : htmlResponse('<html>Try again later</html>') });
  assert.equal(result.snapshot.total, previous.total);
  assert.equal(result.refreshed, false);
});
