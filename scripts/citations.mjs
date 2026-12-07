const textContent = html => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|&#x0*a0;/gi, ' ').trim();

export function parseCitationTotal(html) {
  const table = html.match(/<table\b[^>]*\bid\s*=\s*["']gsc_rsb_st["'][^>]*>([\s\S]*?)<\/table>/i)?.[1];
  if (!table) throw new Error('Scholar did not return a citation table.');
  for (const [, row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match => textContent(match[1]));
    if (cells[0] !== 'Citations') continue;
    const value = cells[1]?.replace(/[\s\u00a0\u202f]/g, '');
    if (!value || !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) throw new Error('Scholar returned an invalid citation total.');
    const total = Number(value.replace(/,/g, ''));
    if (!Number.isSafeInteger(total)) throw new Error('Scholar returned an invalid citation total.');
    return total;
  }
  throw new Error('Scholar did not return the all-time Citations row.');
}

export function validateCitationSnapshot(snapshot, profileUrl, now = new Date()) {
  const profileId = new URL(profileUrl).searchParams.get('user');
  if (!profileId || snapshot?.profileId !== profileId) throw new Error('Citation snapshot belongs to a different Scholar profile.');
  if (!Number.isSafeInteger(snapshot.total) || snapshot.total < 0) throw new Error('Citation snapshot has an invalid total.');
  const updated = Date.parse(snapshot.updatedAt);
  if (!Number.isFinite(updated) || updated > now.getTime() + 300000) throw new Error('Citation snapshot has an invalid update time.');
  return { profileId, total: snapshot.total, updatedAt: new Date(updated).toISOString(), source: profileUrl };
}

// Fetches run during publishing, never in a visitor's browser. The previous
// published snapshot preserves successful updates between clean CI checkouts.
export async function refreshCitationSnapshot({ previous, profileUrl, publishedUrl, fetchImpl = fetch, now = new Date(), warn = console.warn }) {
  let snapshot = validateCitationSnapshot(previous, profileUrl, now);
  const request = url => fetchImpl(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'text/html, application/json' } });
  if (publishedUrl) {
    try {
      const response = await request(publishedUrl);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const published = validateCitationSnapshot(await response.json(), profileUrl, now);
      if (Date.parse(published.updatedAt) > Date.parse(snapshot.updatedAt)) snapshot = published;
    } catch (error) {
      warn('Could not read the previous published citation snapshot: ' + error.message);
    }
  }
  try {
    const response = await request(profileUrl);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const total = parseCitationTotal(await response.text());
    snapshot = validateCitationSnapshot({ profileId: snapshot.profileId, total, updatedAt: now.toISOString() }, profileUrl, now);
    return { snapshot, refreshed: true };
  } catch (error) {
    warn(`Scholar refresh failed: ${error.message} Keeping ${snapshot.total} citations from ${snapshot.updatedAt}.`);
    return { snapshot, refreshed: false };
  }
}
