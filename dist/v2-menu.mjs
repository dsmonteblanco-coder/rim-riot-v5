// Round 3: Rim Riot v2 start menu + team select (all 30 original v2 franchises) driving v5 kits and HUD.
import { FRANCHISES, DEFAULT_MATCHUP, franchiseById, franchiseKit, openTeamSelect, logoURL } from './v2-roster.mjs';
import { setKits, onKits } from './hooper-rig.mjs';

const KEY = 'rimriot5.matchup';
let options = (() => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.matchup)) return o; } catch {} return { matchup: DEFAULT_MATCHUP.slice() }; })();

const dist = (a, b) => { const r = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }; const A = r(a), B = r(b); return Math.hypot(A[0]-B[0], A[1]-B[1], A[2]-B[2]) / 441; };
export function matchupKits(ids = options.matchup) {
  const f0 = franchiseById(ids[0]) || franchiseById(DEFAULT_MATCHUP[0]);
  const f1 = franchiseById(ids[1]) || franchiseById(DEFAULT_MATCHUP[1]);
  const k0 = franchiseKit(f0, 'home', 0);
  let k1 = franchiseKit(f1, 'home', 1);
  if (dist(k0.primary, k1.primary) < .22) k1 = franchiseKit(f1, 'away', 1);
  if (dist(k0.primary, k1.primary) < .22) k1 = { ...k1, primary: f1.c2, shorts: f1.c2 };
  // Round 11: two light kits (white vs gold) read as the same team under warm arena light; the away side goes dark.
  const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; };
  if (lum(k0.primary) > .5 && lum(k1.primary) > .5) { const dark = [f1.c2, f1.c1].find(c => c && lum(c) < .4) || '#1b1b2a'; k1 = { ...k1, primary: dark, shorts: dark }; }
  else if (lum(k0.primary) < .4 && lum(k1.primary) < .4) k1 = franchiseKit(f1, 'away', 1);
  return [{ f: f0, kit: k0 }, { f: f1, kit: k1 }];
}

export function teamLabels() { const [a, b] = matchupKits(); return [a.f.abbr, b.f.abbr]; }
function hud() {
  const [a, b] = matchupKits();
  // Round 18: trim (piping, numbers, wordmark) = the club's other colour unless it is too close to the jersey
  const trimOf = (k, f) => { const c = [k.secondary, f.c2, f.c1, k.accent].find(c => c && dist(c, k.primary) > .3) || (dist(k.primary, '#ffffff') < .3 ? '#111111' : '#f3f3f3'); return c; };
  const edgeOf = (k, t) => [k.accent, '#111111', '#f3f3f3'].find(c => c && dist(c, k.primary) > .25 && dist(c, t) > .25) || '#111111';
  const ka = { primary: a.kit.primary, shorts: a.kit.shorts, name: a.f.city, word: a.f.nick || a.f.city }, kb = { primary: b.kit.primary, shorts: b.kit.shorts, name: b.f.city, word: b.f.nick || b.f.city };
  ka.trim = trimOf(a.kit, a.f); ka.edge = edgeOf(a.kit, ka.trim); kb.trim = trimOf(b.kit, b.f); kb.edge = edgeOf(b.kit, kb.trim);
  setKits(ka, kb);
  const home = document.querySelector('.score .team.teal'), away = document.querySelector('.score .team.clay');
  const label = (el, f, kit, before) => {
    let img = el.querySelector('img.teamlogo');
    if (!img) { img = document.createElement('img'); img.className = 'teamlogo'; img.alt = ''; before ? el.prepend(img) : el.append(img); }
    img.src = logoURL(f, 64);
    let name = el.querySelector('span.teamname');
    if (!name) { name = document.createElement('span'); name.className = 'teamname'; before ? img.after(name) : img.before(name); }
    name.textContent = f.abbr;
    for (const n of [...el.childNodes]) if (n.nodeType === 3 && n.textContent.trim()) n.textContent = '';
    el.style.borderBottomColor = kit.primary;
    el.title = f.city + ' ' + f.nick;
  };
  if (home) label(home, a.f, a.kit, true);
  if (away) label(away, b.f, b.kit, false);
  const m = document.getElementById('v2matchup');
  if (m) m.textContent = (a.f.city + ' ' + a.f.nick).toUpperCase() + ' vs ' + (b.f.city + ' ' + b.f.nick).toUpperCase();
}
function save(sel) { options.matchup = sel.slice(); try { localStorage.setItem(KEY, JSON.stringify(options)); } catch {} hud(); }

export function installMenu() {
  const sheet = document.querySelector('#overlay .sheet');
  const overlay = document.getElementById('overlay');
  if (!sheet || document.getElementById('v2title')) { hud(); return; }
  sheet.classList.add('v2-menu');
  const kicker = sheet.querySelector('.kicker'); if (kicker) kicker.hidden = true;
  const title = document.getElementById('title');
  const h = document.createElement('h1'); h.id = 'v2title'; h.className = 'v2-logo'; h.innerHTML = 'RIM<span>RIOT</span>';
  title.before(h); title.hidden = true;
  const lead = document.getElementById('lead');
  const m = document.createElement('p'); m.id = 'v2matchup'; m.className = 'v2-matchup';
  lead.before(m);
  const sub = document.createElement('p'); sub.className = 'v2-sub'; sub.textContent = '5-on-5 full court · 4 quarters';
  m.after(sub);
  const btns = sheet.querySelector('.menubtns');
  const choose = document.createElement('button'); choose.id = 'chooseTeams'; choose.className = 'secondary'; choose.type = 'button'; choose.textContent = 'CHOOSE TEAMS';
  btns.append(choose);
  const sync = () => { const menu = !overlay.hidden && document.getElementById('restart').hidden && /^PLAY 5 ON 5$/.test(document.getElementById('primary').textContent.trim()); sheet.classList.toggle('v2-show', menu); };
  new MutationObserver(sync).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(sync).observe(document.getElementById('restart'), { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(sync).observe(document.getElementById('primary'), { childList: true, characterData: true, subtree: true });
  sync();
  choose.addEventListener('click', () => openTeamSelect(options, sel => save(sel), () => {}));
  // v2 flow: PLAY opens team select, START GAME tips off.
  document.getElementById('primary').addEventListener('click', e => {
    if (!sheet.classList.contains('v2-show') || window.__v2skipTeamSelect) return;
    e.stopImmediatePropagation(); e.preventDefault();
    openTeamSelect(options, sel => { save(sel); window.__v2skipTeamSelect = true; document.getElementById('primary').click(); window.__v2skipTeamSelect = false; }, () => {});
  }, true);
  hud();
}
