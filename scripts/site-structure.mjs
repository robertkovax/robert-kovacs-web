const chronological = (a, b) => b.year - a.year || b.number - a.number;
export const isChiUistFullPaper = paper => /\bACM (?:CHI|UIST)\b/.test(paper.venue) && /\bfull paper\b/i.test(paper.venue);

export function createSitePlan(data, defaultPage = data.defaultPage || 'academia') {
  if (!['academia', 'industry'].includes(defaultPage)) throw new Error('defaultPage must be academia or industry.');
  return {
    defaultPage,
    redirectPath:defaultPage+'/',
    routes:[{path:'academia/',audience:'academia'},{path:'industry/',audience:'industry'}]
  };
}

export function renderRootRedirect(defaultPage, siteUrl = '') {
  const {redirectPath} = createSitePlan({},defaultPage);
  const canonical = siteUrl ? new URL(redirectPath,siteUrl).href.replace(/&/g,'&amp;').replace(/"/g,'&quot;') : '';
  return `<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Robert Kovacs</title>
  <meta http-equiv="refresh" content="0;url=${redirectPath}">
  ${canonical ? `<link rel="canonical" href="${canonical}">` : ''}
  <link rel="alternate" type="text/plain" title="AI-readable overview" href="llms.txt">
  <script>
    const target = ${JSON.stringify(redirectPath)} + (location.protocol === 'file:' ? 'index.html' : '');
    location.replace(target + location.search + location.hash);
  </script>
</head><body><p><a href="${redirectPath}index.html">Continue to ${defaultPage}</a></p></body></html>
`.replace(/[\t ]+$/gm,'');
}

export function publicationGroups(data, audience, summaries = {}) {
  let groups;
  if (audience === 'academia') {
    groups = [
      {id:'research',title:'Fullpapers at ACM CHI and ACM UIST',papers:data.publications.filter(isChiUistFullPaper).sort(chronological)},
      {id:'other-publications',title:'Other publications',papers:data.publications.filter(paper => !isChiUistFullPaper(paper)).sort(chronological)}
    ];
  } else if (audience === 'industry') {
    const ids = ['airforce','airtied','trusscillator','trussformer','trussfab','protopiper'];
    groups = [
      {id:'research',title:'Large scale fabrication',papers:ids.map(id => {
        const paper = data.publications.find(paper => paper.id === id);
        if (!paper) throw new Error('Missing industry fabrication paper: ' + id);
        return paper;
      })},
      {id:'other-papers',title:'Other full papers at ACM CHI and ACM UIST',papers:data.publications.filter(paper => !ids.includes(paper.id)).sort(chronological)}
    ];
  } else throw new Error('Unknown audience: ' + audience);
  let index = 0;
  groups = groups.map(group => ({...group,papers:group.papers.map((paper,groupIndex) => ({
    ...paper, sourceNumber:paper.number, number:audience === 'academia' ? group.papers.length - groupIndex : data.publications.length - index++, ...(summaries[paper.id] ? {summary:summaries[paper.id]} : {})
  }))}));
  return {groups,publications:groups.flatMap(group => group.papers)};
}
