'use strict';
// FIS（fis-ski.com）の公式ページからスキージャンプの日程・結果・W杯総合を読む（2026-11-28 ジャンプ.com の毎日更新）
//   取れた事実だけを返す。読めなかったものは入れない（推測で埋めない）。
const UA = 'jump-com-update-bot/1.0 (+https://xn--yck2c9azd.com/)';
const BASE = 'https://www.fis-ski.com/DB';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en' } });
      if (r.ok) { await sleep(800); return await r.text(); }
      if (r.status < 500) throw new Error('HTTP ' + r.status + ' ' + url);
    } catch (e) { if (i === 2) throw e; }
    await sleep(3000 * (i + 1));
  }
}
const text = html => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '\n')
  .split('\n').map(s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim())
  .filter(s => s && !/(?:href|target|class)=|^[a-z-]*">$|^-->$|^<input/.test(s));
const seasonOf = (d = new Date()) => (d.getUTCMonth() >= 6 ? d.getUTCFullYear() + 1 : d.getUTCFullYear());

// カレンダー：W杯（WC）と世界選手権（WSC）の大会 ID
async function events(season) {
  const out = [];
  for (const cat of ['WC', 'WSC']) {
    const html = await get(BASE + '/ski-jumping/calendar-results.html?eventselection=&place=&sectorcode=JP&seasoncode=' + season +
      '&categorycode=' + cat + '&disciplinecode=&gendercode=&racedate=&racecodex=&nationcode=&seasonmonth=X-' + season + '&saveselection=-1&seasonselection=');
    for (const id of new Set([...html.matchAll(/event-details\.html\?sectorcode=JP&(?:amp;)?eventid=(\d+)/g)].map(m => m[1]))) out.push({ id, cat });
  }
  return out;
}

// 大会の中の競技（予選は除く）：日付・時刻・種目・男女・結果の有無・中止
async function races(eventId, season) {
  const html = await get(BASE + '/general/event-details.html?sectorcode=JP&eventid=' + eventId + '&seasoncode=' + season);
  const place = (html.match(/<title>FIS \| ([^(<]+?) \(([A-Z]{3})\) - Event Details/) || []).slice(0);
  const rows = html.split(/(?=<div class="g-row[^"]*">\s*<a[^>]*results\.html\?sectorcode=JP&amp;raceid=)/);
  const seen = new Set(), list = [];
  for (const b of rows) {
    const id = (b.match(/raceid=(\d+)/) || [])[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const chunk = b.slice(0, 8000);
    const t = text(chunk);
    const kind = t.find(s => /Hill|Team|Super/i.test(s)) || '';
    if (/Qualification|Training|Trial/i.test(kind)) continue;
    const g = t.find(s => /^(M|W|A)$/.test(s)) || '';
    list.push({
      raceid: id, event: eventId,
      date: (chunk.match(/data-date="(\d{4}-\d\d-\d\d)"/) || [])[1] || '',
      time: (chunk.match(/data-time="(\d\d:\d\d)"/) || [])[1] || '',
      tz: (chunk.match(/data-timezone="([^"]+)"/) || [])[1] || '',
      kind, gender: g,
      results: /title="Data available"/.test(chunk),
      cancelled: /title="Cancelled"/.test(chunk),
      place: place[1] ? place[1].trim() : '', nation: place[2] || '',
    });
  }
  return list;
}

// 1競技の結果：上位3人（組）と日本の選手・チーム
async function result(raceid) {
  const html = await get(BASE + '/general/results.html?sectorcode=JP&raceid=' + raceid);
  const head = ((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '').replace(/^FIS \| /, '');
  const rows = html.split(/<a class="table-row[^"]*"/).slice(1).map(r => text(r.split('</a>')[0]));
  const people = [];
  for (const c of rows) {
    const rank = Number(c[0]);
    if (!Number.isInteger(rank) || rank < 1) continue;
    const ni = c.findIndex(s => /^[A-Z]{3}$/.test(s));
    if (ni < 0) continue;
    const isPerson = /^\d{4}$/.test(c[ni - 1] || '');
    const name = isPerson ? c[ni - 2] : '';   // 団体は国で表す（名前は空）
    const total = [...c].reverse().find(s => /^\d+\.\d$/.test(s) && !s.startsWith('-')) || '';
    people.push({ rank, name, nation: c[ni], total: isPerson ? (c[c.length - 2] || total) : total });
  }
  if (!people.length) return null;
  return { head, top: people.filter(p => p.rank <= 3).slice(0, 6), jpn: people.filter(p => p.nation === 'JPN'), n: people.length };
}

// W杯の個人総合（男子 M・女子 W）：上位10と日本の選手
async function standings(season, gender) {
  const html = await get(BASE + '/ski-jumping/cup-standings.html?sectorcode=JP&seasoncode=' + season + '&cupcode=WC&disciplinecode=ALL&gendercode=' + gender + '&nationcode=');
  const rows = html.split(/<a class="table-row[^"]*"/).slice(1).map(r => text(r.split('</a>')[0]));
  const list = [];
  for (const c of rows) {
    const nums = c.filter(s => /^\d+$/.test(s)).map(Number);
    if (c.length < 3 || !/^[A-Z]{3}$/.test(c[1]) || nums.length < 2) continue;
    list.push({ rank: nums[0], name: c[0], nation: c[1], points: nums[1] });
  }
  return { top: list.filter(p => p.rank <= 10), jpn: list.filter(p => p.nation === 'JPN') };
}

module.exports = { events, races, result, standings, seasonOf };
