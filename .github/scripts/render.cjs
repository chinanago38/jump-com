'use strict';
// 毎日変わる欄（data-live）の中身を data/live.json から作る。build.js（手元）と daily.cjs（Actions）の両方が使う。
//   書くのは取れた事実だけ。終わった競技は「予定」から外し、結果の欄へ移す。日付は必ず年つき。
const PLACE = {
  Lillehammer: 'リレハンメル', Ruka: 'ルカ', Kuusamo: 'ルカ', Wisla: 'ヴィスワ', Hinzenbach: 'ヒンツェンバッハ', Klingenthal: 'クリンゲンタール',
  Engelberg: 'エンゲルベルク', 'St. Moritz': 'サンモリッツ', Oberstdorf: 'オーベルストドルフ', 'Garmisch-Partenkirchen': 'ガルミッシュ＝パルテンキルヒェン',
  Innsbruck: 'インスブルック', Bischofshofen: 'ビショフスホーフェン', Villach: 'フィラッハ', Zakopane: 'ザコパネ', Sapporo: '札幌', Zao: '蔵王',
  Willingen: 'ヴィリンゲン', 'Lake Placid': 'レークプラシッド', Lahti: 'ラハティ', Oslo: 'オスロ', Vikersund: 'ヴィケルスン', Planica: 'プラニツァ',
  Zhangjiakou: '張家口', Ljubno: 'リュブノ', Falun: 'ファールン', Trondheim: 'トロンハイム', 'Titisee-Neustadt': 'ティティゼー＝ノイシュタット',
  'Bad Mitterndorf': 'バート・ミッテルンドルフ', Kulm: 'クルム', Predazzo: 'プレダッツォ', 'Val di Fiemme': 'ヴァル・ディ・フィエンメ',
  Harrachov: 'ハラホフ', Hakuba: '白馬', Rasnov: 'ルシュノフ', Courchevel: 'クールシュヴェル',
  // FIS が大会名で出す複数会場の大会（会場名は出ない）
  'FIS Four Hills Tournament': 'ジャンプ週間', 'Four Hills Tournament': 'ジャンプ週間',
};
const NATION = {
  AUT: 'オーストリア', NOR: 'ノルウェー', GER: 'ドイツ', SLO: 'スロベニア', POL: 'ポーランド', JPN: '日本', SUI: 'スイス', FIN: 'フィンランド',
  CZE: 'チェコ', ITA: 'イタリア', USA: '米国', CAN: 'カナダ', CHN: '中国', FRA: 'フランス', EST: 'エストニア', KAZ: 'カザフスタン',
  BUL: 'ブルガリア', ROU: 'ルーマニア', TUR: 'トルコ', UKR: 'ウクライナ', SWE: 'スウェーデン', KOR: '韓国', SVK: 'スロバキア',
};
// 日本の選手（FIS の表記 → 日本語）。載っていない人は FIS の表記のまま出す
const JPN_NAME = {
  'KOBAYASHI Ryoyu': '小林陵侑', 'NIKAIDO Ren': '二階堂蓮', 'NAKAMURA Naoki': '中村直幹', 'SATO Yukiya': '佐藤幸椰',
  'KOBAYASHI Junshiro': '小林潤志郎', 'KASAI Noriaki': '葛西紀明', 'TAKANASHI Sara': '高梨沙羅', 'MARUYAMA Nozomi': '丸山希',
  'ITO Yuki': '伊藤有希', 'SETO Yuka': '勢藤優花', 'IWABUCHI Kaori': '岩渕香里',
};
const PLAYERS = {
  'kobayashi-ryoyu': 'KOBAYASHI Ryoyu', 'nikaido-ren': 'NIKAIDO Ren', 'takanashi-sara': 'TAKANASHI Sara',
  'maruyama-nozomi': 'MARUYAMA Nozomi', 'ito-yuki': 'ITO Yuki', 'kasai-noriaki': 'KASAI Noriaki',
};
const WD = ['日', '月', '火', '水', '木', '金', '土'];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const place = p => PLACE[p] || p;
const nation = n => NATION[n] || n;
const person = n => JPN_NAME[n] || n;
const jdate = iso => { const [y, m, d] = iso.split('-').map(Number); return y + '年' + m + '月' + d + '日（' + WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + '）'; };
const todayJST = (now = new Date()) => new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function kind(r) {
  const k = r.kind || '';
  const hill = /Flying/i.test(k) ? 'フライング' : /Large/i.test(k) ? 'ラージヒル' : /Normal/i.test(k) ? 'ノーマルヒル' : '';
  const mixed = /Mixed/i.test(k) || (r.gender === 'A' && /Team/i.test(k));
  const type = /Super/i.test(k) ? 'スーパーチーム' : mixed ? '混合団体' : /Team/i.test(k) ? '団体' : '個人';
  const g = mixed ? '' : r.gender === 'M' ? '男子 ' : r.gender === 'W' ? '女子 ' : '';
  return g + type + (hill ? ' ' + hill : '');
}
// 現地の時刻 → 日本時間（FIS に時刻があるときだけ）
function jstTime(r) {
  if (!r.time || !r.tz) return '';
  try {
    const guess = Date.parse(r.date + 'T' + r.time + ':00Z');
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: r.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const p = Object.fromEntries(f.formatToParts(new Date(guess)).map(x => [x.type, x.value]));
    const off = Date.parse(p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':00Z') - guess;
    const j = new Date(guess - off + 9 * 3600e3).toISOString();
    return (j.slice(0, 10) === r.date ? '' : jdate(j.slice(0, 10)) + ' ') + j.slice(11, 16) + '（日本時間）';
  } catch { return ''; }
}
const table = (label, head, rows) => '<div class="fact-table" tabindex="0" role="region" aria-label="' + esc(label) + '"><table><thead><tr>' +
  head.map(h => '<th scope="col">' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
  rows.map(r => '<tr>' + r.map((c, i) => i === 0 ? '<th scope="row">' + c + '</th>' : '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
const fisLink = r => '<a href="https://www.fis-ski.com/DB/general/results.html?sectorcode=JP&amp;raceid=' + esc(r.raceid) + '">FIS の結果</a>';
const who = p => p.name ? esc(person(p.name)) + '（' + esc(nation(p.nation)) + '）' : esc(nation(p.nation));
const done = r => r.result && r.result.top && r.result.top.length;
const asOf = live => '<p class="live-asof">FIS の公式の発表をもとに、<time datetime="' + esc(live.updated) + '">' + jdate(live.updated) + '</time>に更新。</p>';

function blocks(live, today = todayJST()) {
  const all = (live.races || []).filter(r => !r.cancelled).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const finished = all.filter(done);
  const upcoming = all.filter(r => !done(r) && r.date >= today);
  const out = {};
  // トップ：今日・今週の大会
  const week = upcoming.filter(r => r.date <= addDays(today, 6));
  const shown = week.length ? week : upcoming.slice(0, 4);
  out['home-week'] = { title: week.length ? '今日・今週の大会' : '次の大会', html: shown.length ? table('今週の大会', ['日付（現地）', '会場・種目'],
    shown.map(r => [jdate(r.date) + (jstTime(r) ? '<br><small>' + jstTime(r) + '</small>' : ''), esc(place(r.place)) + '（' + esc(nation(r.nation)) + '）<br>' + esc(kind(r))])) + asOf(live) : '' };
  // トップ：最新の結果
  const latest = finished.slice(-4).reverse();
  out['home-latest'] = { title: '最新の結果', html: latest.length ? table('最新の結果', ['競技', '1位', '日本勢の最上位'],
    latest.map(r => [jdate(r.date) + '<br>' + esc(place(r.place)) + ' ' + esc(kind(r)), who(r.result.top[0]),
      r.result.jpn.length ? who(r.result.jpn[0]) + ' ' + r.result.jpn[0].rank + '位' : '—'])) + '<p>くわしくは<a class="btn" href="/results/">今季の結果と総合順位</a></p>' : '' };
  // トップ：お知らせ（FIS の発表で載せたこと）
  const notes = (live.notes || []).slice(-6).reverse();
  out['home-news'] = { title: 'お知らせ', html: notes.length ? '<ul class="live-notes">' + notes.map(n => '<li><time datetime="' + esc(n.date) + '">' + jdate(n.date) + '</time> ' + esc(n.text) + '</li>').join('') + '</ul>' : '' };
  // 結果の面：今季の全競技
  out['results-all'] = { title: '今季の全競技の結果（毎日更新）', html: finished.length ? table('今季の全競技の結果', ['競技', '表彰台', '日本勢'],
    finished.slice().reverse().map(r => [jdate(r.date) + '<br>' + esc(place(r.place)) + '<br>' + esc(kind(r)) + '<br>' + fisLink(r),
      r.result.top.slice(0, 3).map(p => p.rank + '位 ' + who(p)).join('<br>'),
      r.result.jpn.slice(0, 6).map(p => p.rank + '位 ' + who(p)).join('<br>') || '—'])) + asOf(live) : '' };
  // W杯の面：個人総合
  for (const [g, id, label] of [['M', 'wc-men-standings', '男子'], ['W', 'wc-women-standings', '女子']]) {
    const s = live.standings && live.standings[g];
    const rows = s ? [...s.top, ...s.jpn.filter(p => p.rank > 10)] : [];
    out[id] = { title: label + 'W杯 個人総合の順位（毎日更新）', html: rows.length ? table(label + 'の個人総合', ['順位', '選手', '国・地域', 'ポイント'],
      rows.map(p => [p.rank + '位', esc(person(p.name)), esc(nation(p.nation)), String(p.points)])) + asOf(live) : '' };
  }
  // 大会の面：その会場の競技
  for (const [id, places, label] of [['event-sapporo', ['Sapporo'], '札幌'], ['event-zao', ['Zao'], '蔵王'],
    ['event-four-hills', ['Oberstdorf', 'Garmisch-Partenkirchen', 'Innsbruck', 'Bischofshofen', 'FIS Four Hills Tournament', 'Four Hills Tournament'], 'ジャンプ週間']]) {
    const rs = all.filter(r => places.includes(r.place));
    out[id] = { title: label + 'の競技と結果（毎日更新）', html: rs.length ? table(label + 'の競技', ['競技', '結果', '日本勢'],
      rs.map(r => [jdate(r.date) + '<br>' + esc(place(r.place)) + '<br>' + esc(kind(r)),
        done(r) ? r.result.top.slice(0, 3).map(p => p.rank + '位 ' + who(p)).join('<br>') : (r.date >= today ? '予定' : '—'),
        done(r) ? (r.result.jpn.slice(0, 4).map(p => p.rank + '位 ' + who(p)).join('<br>') || '—') : '—'])) + asOf(live) : '' };
  }
  // 選手の面：最近の成績
  for (const [slug, name] of Object.entries(PLAYERS)) {
    const rs = finished.filter(r => r.result.jpn.some(p => p.name === name)).slice(-6).reverse();
    const g = Object.values(live.standings || {}).map(s => s.jpn.find(p => p.name === name)).find(Boolean);
    out['player-' + slug] = { title: '最近の成績（毎日更新）', html: rs.length || g ? (rs.length ? table('最近の成績', ['競技', '順位', '得点'],
      rs.map(r => { const p = r.result.jpn.find(x => x.name === name); return [jdate(r.date) + '<br>' + esc(place(r.place)) + ' ' + esc(kind(r)), p.rank + '位', esc(p.total || '—')]; })) : '') +
      (g ? '<p>W杯の個人総合は' + g.rank + '位（' + g.points + 'ポイント）。</p>' : '') + asOf(live) : '' };
  }
  // 日本代表の面：今季の日本勢の最高順位
  const best = new Map();
  for (const r of finished) for (const p of r.result.jpn) if (p.name) {
    const b = best.get(p.name) || { best: 999, n: 0, at: r };
    b.n++; if (p.rank < b.best) { b.best = p.rank; b.at = r; }
    best.set(p.name, b);
  }
  out['jpn-season'] = { title: '日本勢の今季の最高順位（毎日更新）', html: best.size ? table('日本勢の今季の最高順位', ['選手', '最高順位（競技）', '出場'],
    [...best].sort((a, b) => a[1].best - b[1].best).map(([n, b]) => [esc(person(n)), b.best + '位<br><small>' + jdate(b.at.date) + ' ' + esc(place(b.at.place)) + '</small>', b.n + '競技'])) + asOf(live) : '' };
  return out;
}

// どの面にどの欄を置くか
const PAGES = {
  '/': ['home-week', 'home-latest', 'home-news'], '/results/': ['results-all'], '/world-cup/': ['wc-men-standings'],
  '/world-cup-women/': ['wc-women-standings'], '/sapporo/': ['event-sapporo'], '/zao/': ['event-zao'], '/four-hills/': ['event-four-hills'],
  '/japan-team/': ['jpn-season'], ...Object.fromEntries(Object.keys(PLAYERS).map(s => ['/players/' + s + '/', ['player-' + s]])),
};
// 中身が無い欄は hidden のまま置いておき、事実が入った日に daily.cjs が表に出す
const section = (id, b) => '<section class="panel live" id="live-' + id + '" data-live="' + id + '"' + (b && b.html ? '' : ' hidden') + '><h2>' + esc(b && b.title || '') + '</h2>' + (b && b.html || '') + '</section>';
// HTML の中の data-live の欄を差し替える（中に section は入れない決まり）
function apply(html, bl) {
  return html.replace(/<section class="panel live" id="live-([a-z0-9-]+)" data-live="[a-z0-9-]+"(?: hidden)?>[\s\S]*?<\/section>/g,
    (m, id) => bl[id] && bl[id].html ? section(id, bl[id]) : m);
}
function sitemap(siteUrl, paths, lastmod) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    paths.map(p => '  <url><loc>' + esc(new URL(p, siteUrl).href) + '</loc>' + (lastmod[p] ? '<lastmod>' + lastmod[p] + '</lastmod>' : '') + '</url>').join('\n') + '\n</urlset>\n';
}
module.exports = { blocks, apply, section, sitemap, PAGES, todayJST, jdate, place, kind };
