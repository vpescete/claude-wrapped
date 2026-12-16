// Builds the screens from the data, moves between them, and keeps the 3D world in step.
const L = COPY[D.lang] || COPY.en;
const num = (x, o) => x.toLocaleString(L.locale, { useGrouping: 'always', ...o });
const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
const F = {
  n: num, p: x => num(x, { style: 'percent', maximumFractionDigits: x < .1 ? 1 : 0 }), month: i => L.months[i],
  date: s => new Date(s + 'T12:00').toLocaleDateString(L.locale, { day: 'numeric', month: 'long' }),
  big: x => new Intl.NumberFormat(L.locale, { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 1 }).format(x),
  novel: w => L.prompts.novel(F.p(w / L.prompts.words)), late: D.since > `${D.year}-01-31`,
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = id => document.getElementById(id);
const P = D.prompts, peak = P ? P.hours.indexOf(Math.max(...P.hours)) : 0;
const period = L.range(F.date(D.since), F.date(D.today));
const sum = a => a.reduce((s, x) => s + x[1], 0);
const words = (title, text, extra = '') => `<h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}${extra}`;
const bars = (rows, show) => `<ol class="rows">${rows.map(([k, v]) => `<li style="--v:${(v / rows[0][1] * 100).toFixed(1)}%"><span>${esc(k)}</span><span>${show(v)}</span></li>`).join('')}</ol>`;
const spoken = rows => `<ul class="sr">${rows.map(([k, v]) => `<li>${esc(k)}: ${F.n(v)}</li>`).join('')}</ul>`;
const icon = k => `<svg viewBox="0 0 7 7" aria-hidden="true">${SPRITES[k].split(' ').map((r, y) => [...r].map((c, x) => c === '#' ? `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>` : '').join('')).join('')}</svg>`;
const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + L.persona.and + a[a.length - 1] : a[0];

const totalModels = sum(D.models), totalTools = D.tools_recent;
const facts = [
  P && [F.n(P.total), 'prompts'], D.commits && [F.n(D.commits.total), 'commits'], D.actions && [F.n(D.actions), 'actions'],
  D.persona.kind && [L.summary.short[D.persona.kind], 'profile'], D.skills.length && [D.skills[0][0], 'skill'], D.models.length && [D.models[0][0], 'model'],
  D.projects.length && D.projects[0][0][0] !== '#' && [D.projects[0][0], 'project'], P && [`${peak}:00`, 'hour'], P && P.streak > 1 && [F.n(P.streak), 'streak'],
].filter(Boolean);

// [id, field colour, dark?, available?, footnote, html]
const screens = [
  ['cover', '#f0eee6', 0, 1, L.cover.foot(D, F), () => words(L.cover.title(D), L.cover.text(D), `<div class="acts"><button class="main" data-go="1">${L.cover.start}</button><button data-go="-1">${L.cover.skip}</button></div>`)],
  ['commits', '#bcd1ca', 0, D.commits, D.commits && L.commits.foot(D), () => words(L.commits.title(D, F), L.commits.text(D, F), spoken(D.commits.months.map((v, i) => [F.month(i), v])))],
  ['prompts', '#e3dacc', 0, P, period, () => words(L.prompts.title(D, F), L.prompts.text(D, F), (P.streak > 1 ? `<p>${esc(L.prompts.streak(D, F))}</p>` : '') + spoken(L.months.map((m, i) => [m, sum(Object.entries(P.days).filter(([d]) => +d.slice(5, 7) === i + 1))]).filter(x => x[1])))],
  ['hours', '#1f1e1d', 1, P, `${period}. ${L.hours.foot}`, () => words(L.hours.title(peak), L.hours.text(D, F, peak, [22, 23, 0, 1, 2, 3, 4].reduce((s, h) => s + P.hours[h], 0)), spoken(P.hours.map((v, h) => [`${h}:00`, v])))],
  ['persona', '#c3d6ea', 0, D.persona.kind, L.persona.foot(D.persona.source), () => words(L.persona.kinds[D.persona.kind], D.persona.languages.length ? L.persona.text(list(D.persona.languages.slice(0, 3).map(l => l[0]))) : '', bars(D.persona.areas.slice(0, 5).map(([k, v]) => [L.persona.areas[k], v]), F.p))],
  ['skills', '#cbcadb', 0, D.skills.length, L.skills.foot, () => words(L.skills.title(D), L.skills.text(D, F), bars(D.skills.slice(0, 5), F.n))],
  ['projects', '#ebcece', 0, D.projects.length > 1, period, () => words(L.projects.title(D), L.projects.text(D, F), bars(D.projects.slice(0, 5), F.n))],
  ['models', '#d5dcc3', 0, D.models.length, `${period}. ${L.models.foot}`, () => D.models.length > 1 ? words(L.models.title(D, F, D.models[0][1] / totalModels), D.covered ? L.models.text(D, F) : '', bars(D.models.slice(0, 5), v => F.p(v / totalModels))) : words(L.models.one(D), '')],
  ['tools', '#2b2a27', 1, D.tools.length, `${period}. ${L.tools.foot(D, F)}`, () => words(L.tools.title(D, F), L.tools.text(D, F), bars(D.tools.slice(0, 5).map(([k, v]) => [L.tools.names[k], v]), v => F.p(v / totalTools)))],
  ['automation', '#e6c8d4', 0, D.automation, D.automation && L.range(F.date(D.automation.since), F.date(D.today)), () => words(L.automation.title(D, F), L.automation.text(D, F))],
  ['badges', '#f0eee6', 0, D.badges.length, period, () => words(L.badges.title, '', `<ul class="habits">${D.badges.map(([k, a, b], i) => `<li style="--c:${MIXED[i % MIXED.length]}">${icon(k)}<div><h2>${esc(L.badges.list[k][0])}</h2><span>${esc(L.badges.list[k][1](F, a, b, D.covered && F.date(D.covered)))}</span></div></li>`).join('')}</ul>`)],
  ['summary', '#1f1e1d', 1, 1, `${period}. ${L.summary.foot}`, () => `<div class="card"><h1>${esc(L.summary.title(D))}</h1><dl>${facts.map(([v, k]) => `<div><dt>${esc(L.summary.rows[k])}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>
    <div class="acts"><button class="main" id="pictures">${L.share.open}</button><button id="copy">${L.summary.copy}</button><button data-go="0">${L.summary.again}</button></div>
    <details><summary>${L.summary.how}</summary><ul>${L.summary.notes(D, F).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`],
].filter(s => s[3]);

document.documentElement.lang = D.lang;
document.title = `Claude Wrapped ${D.year}`;
$('story').innerHTML = screens.map(([id, , , , , html]) => `<section aria-label="${L[id].name}"><div class="text ${id}">${html()}</div></section>`).join('');
$('ticks').setAttribute('aria-label', L.screens);
$('ticks').innerHTML = screens.map(([id], i) => `<button data-go="${i}" aria-label="${L[id].name}" title="${L[id].name}"></button>`).join('');
$('prev').setAttribute('aria-label', L.prev); $('next').setAttribute('aria-label', L.next);

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const story = $('story'), sections = [...story.children], ticks = [...$('ticks').children];
const world = createWorld($('world'), $('labels'), D, calm);
document.body.classList.toggle('flat', !world); // no 3D: a flat Clawd, and no pictures to share
let here = -1;
function go(i, instant) {
  const to = i < 0 ? sections.length - 1 : Math.min(i, sections.length - 1);
  // far jumps cut straight to the screen: scrolling past ten coloured fields would flash
  story.scrollTo({ left: to * story.clientWidth, behavior: calm || instant || Math.abs(to - here) > 1 ? 'instant' : 'smooth' });
}
function show(i) {
  if (i === here) return;
  here = i;
  const [id, color, dark, , foot] = screens[i];
  document.body.style.backgroundColor = color;
  document.body.classList.toggle('dark', !!dark);
  sections.forEach((s, k) => { s.inert = k !== i; s.classList.toggle('on', k === i); });
  ticks.forEach((t, k) => { t.classList.toggle('done', k <= i); k === i ? t.setAttribute('aria-current', 'step') : t.removeAttribute('aria-current'); });
  $('foot').textContent = foot;
  $('prev').disabled = i === 0; $('next').disabled = i === sections.length - 1;
  try { history.replaceState(null, '', '#' + id); } catch { /* sandboxed viewers may refuse */ }
  if (world) world.show(id);
}
const jump = () => Math.max(screens.findIndex(s => s[0] === location.hash.slice(1)), 0);
story.addEventListener('scroll', () => show(Math.round(story.scrollLeft / story.clientWidth)), { passive: true });
addEventListener('hashchange', () => go(jump()));
addEventListener('resize', () => { world && world.resize(); go(here, true); });
addEventListener('pointermove', e => world && world.point(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), { passive: true });
addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b) return go(+b.dataset.go);
  if (world && !e.target.closest('button, a, summary, .card')) world.poke(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
});
addEventListener('keydown', e => { if ($('share').open) return; const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); go(Math.max(here + s, 0)); } });
$('prev').onclick = () => go(Math.max(here - 1, 0)); $('next').onclick = () => go(here + 1);
$('copy').onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText([L.summary.title(D), ...facts.map(([v, k]) => `${v} · ${L.summary.rows[k]}`)].join('\n')); b.textContent = L.summary.copied; }
  catch { b.textContent = L.summary.failed; }
  setTimeout(() => { b.textContent = L.summary.copy; }, 2500);
};
if (world) world.resize();
const firstScreen = jump();
go(firstScreen, true); show(firstScreen);
