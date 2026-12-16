// Pictures to share: each screen redrawn on a canvas at the size social networks expect.
const SERIF = '"Source Serif 4", Georgia, serif', SANS = '"Hanken Grotesk", system-ui, sans-serif';
// safe: what the apps cover with their own buttons, above and below
const FORMATS = {
  story: { w: 1080, h: 1920, safe: [250, 330], title: 100, rows: 5 },
  post: { w: 1080, h: 1350, safe: [76, 76], title: 88, rows: 4 },
  square: { w: 1080, h: 1080, safe: [64, 64], title: 74, rows: 3 },
  wide: { w: 1920, h: 1080, safe: [76, 76], title: 96, rows: 5 },
};
const NAMING = ['projects', 'automation']; // screens that show project names or the text of a prompt
const HOME_URL = 'github.com/vpescete/claude-wrapped';

function wrapText(ctx, text, max) {
  const fill = width => text.split(' ').reduce((lines, word) => {
    const last = lines[lines.length - 1], longer = last ? `${last} ${word}` : word;
    return ctx.measureText(longer).width <= width || !last ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, ['']);
  const lines = fill(max);
  let width = max; // balance: the narrowest measure that keeps the same number of lines
  while (width > max * .5 && fill(width - 12).length === lines.length) width -= 12;
  return fill(width);
}

// Lays the words out from y = 0 and returns their height and how to paint them.
function layOut(ctx, id, f, hide, ink, soft, wash) {
  const section = sections[screens.findIndex(s => s[0] === id)], width = f === FORMATS.wide ? 800 : f.w - 152, x = 76, paint = [];
  let y = 0;
  const write = (text, font, size, color, { lead = 1.4, dx = 0, max = width, lines = 9 } = {}) => {
    const set = () => { ctx.font = `${font[0]} ${size}px ${font[1]}`; ctx.letterSpacing = font[1] === SERIF ? `${-.02 * size}px` : '0px'; return wrapText(ctx, text, max); };
    let rows = set();
    while (size > 20 && (rows.length > lines || rows.some(r => ctx.measureText(r).width > max))) { size -= 2; rows = set(); }
    const face = ctx.font, spacing = ctx.letterSpacing, top = y;
    paint.push(o => { ctx.font = face; ctx.letterSpacing = spacing; ctx.fillStyle = color; rows.forEach((r, i) => ctx.fillText(r, x + dx, o + top + size * .8 + i * size * lead)); });
    return rows.length * size * lead;
  };
  if (id === 'summary') return card(ctx, f, hide, x, width, paint);
  y += write(section.querySelector('h1').textContent, [400, SERIF], f.title, ink, { lead: 1.08, lines: 3 }) + f.title * .22;
  const rows = [...section.querySelectorAll('.rows li')].slice(0, f.rows);
  if (!(f === FORMATS.square && rows.length)) for (const p of section.querySelectorAll('.text > p')) y += write(p.textContent, [400, SANS], 34, soft) + 14;
  if (rows.length) y += 16;
  for (const li of rows) {
    const [k, v] = [...li.children].map(s => s.textContent), share = parseFloat(li.style.getPropertyValue('--v')) / 100, top = y;
    paint.push(o => {
      ctx.fillStyle = wash; ctx.fillRect(x, o + top, width * share, 58);
      ctx.letterSpacing = '0px'; ctx.fillStyle = ink; ctx.font = `400 31px ${SANS}`; ctx.fillText(k, x + 20, o + top + 40, width - 190);
      ctx.font = `600 31px ${SANS}`; ctx.textAlign = 'right'; ctx.fillText(v, x + width - 20, o + top + 40); ctx.textAlign = 'left';
    });
    y += 64;
  }
  const half = width / 2, habits = id === 'badges' ? [...section.querySelectorAll('.habits li')] : [];
  if (habits.length) y += 24;
  habits.forEach((li, i) => {
    const dx = i % 2 * half, top = y, color = MIXED[i % MIXED.length], sprite = SPRITES[D.badges[i][0]].split(' ');
    paint.push(o => { ctx.fillStyle = color; sprite.forEach((line, r) => [...line].forEach((c, q) => { if (c === '#') ctx.fillRect(x + dx + q * 7, o + top + r * 7, 7.5, 7.5); })); });
    const h = write(li.querySelector('h2').textContent, [450, SERIF], 36, ink, { dx: dx + 68, max: half - 88, lines: 1 });
    y += h; write(li.querySelector('span').textContent, [400, SANS], 25, soft, { dx: dx + 68, max: half - 88, lead: 1.3 }); y -= h;
    if (i % 2 || i === habits.length - 1) y += 134;
  });
  return { height: y, paint };
}

function card(ctx, f, hide, x, width, paint) {
  const shown = facts.filter(([, k]) => !(hide && k === 'project')), pad = 48, cell = (width - pad * 2) / 3, lines = Math.ceil(shown.length / 3);
  const big = f === FORMATS.story ? 1.2 : 1, step = f === FORMATS.square ? 108 : 128 * big, height = pad * 2 + 78 + lines * step - 10;
  const fit = (text, font, size, max) => { do { ctx.font = `${font[0]} ${size}px ${font[1]}`; size -= 1; } while (ctx.measureText(text).width > max && size > 16); };
  paint.push(o => {
    ctx.fillStyle = '#f0eee6'; ctx.beginPath(); ctx.roundRect(x, o, width, height, 28); ctx.fill();
    ctx.fillStyle = '#141413'; ctx.letterSpacing = '-1px'; fit(L.summary.title(D), [400, SERIF], 56, width - pad * 2); ctx.fillText(L.summary.title(D), x + pad, o + pad + 46);
    ctx.letterSpacing = '0px';
    shown.forEach(([value, key], i) => {
      const cx = x + pad + i % 3 * cell, cy = o + pad + 78 + Math.floor(i / 3) * step;
      ctx.fillStyle = '#141413'; fit(value, [450, SERIF], 42 * big, cell - 22); ctx.fillText(value, cx, cy + 52 * big);
      ctx.fillStyle = '#5a5750'; fit(L.summary.rows[key], [400, SANS], 25 * big, cell - 22); ctx.fillText(L.summary.rows[key], cx, cy + 86 * big);
    });
  });
  return { height, paint };
}

let studio = null; // a second world, still and out of sight
async function drawPicture(id, format, hide) {
  const f = FORMATS[format], [, color, dark, , foot] = screens.find(s => s[0] === id), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const ink = dark ? '#faf9f5' : '#141413', soft = dark ? '#c9c6bc' : '#45433e', wash = dark ? 'rgb(250 249 245 / .11)' : 'rgb(20 20 19 / .09)';
  canvas.width = f.w; canvas.height = f.h;
  ctx.fillStyle = color; ctx.fillRect(0, 0, f.w, f.h);
  const words = layOut(ctx, id, f, hide, ink, soft, wash), wide = f === FORMATS.wide;
  const top = f.safe[0] + 100, floor = f.h - f.safe[1] - 56, start = wide ? (f.h - words.height) / 2 : top, end = start + words.height + 20;
  const area = wide ? { x: .735, y: .5, w: .46, h: .72 } : { x: .5, y: (end + floor) / 2 / f.h, w: .88, h: (floor - end) / f.h * .84 };

  if (!studio) { const gl = document.createElement('canvas'); studio = createWorld(gl, document.createElement('div'), D, true); studio.canvas = gl; }
  studio.resize(f.w, f.h, area, 1); studio.show(id);
  ctx.drawImage(studio.canvas, 0, 0);
  ctx.textAlign = 'center'; ctx.letterSpacing = '0px';
  for (const l of studio.labels()) {
    const strong = l.cls === 'strong';
    ctx.font = `${strong ? 600 : 400} ${strong ? 34 : 23}px ${SANS}`; ctx.fillStyle = strong ? ink : soft; ctx.fillText(l.text, l.x, l.y + (l.cls === 'under' ? 24 : -6));
  }
  ctx.textAlign = 'left';
  words.paint.forEach(p => p(start));

  const mark = new Path2D(document.querySelector('.brand path').getAttribute('d'));
  ctx.save(); ctx.translate(76, f.safe[0]); ctx.scale(3.6, 3.6); ctx.fillStyle = CLAY; ctx.fill(mark, 'evenodd'); ctx.restore();
  ctx.fillStyle = ink; ctx.font = `450 36px ${SERIF}`; ctx.fillText(`Claude Wrapped ${D.year}`, 150, f.safe[0] + 30);
  ctx.fillStyle = soft; ctx.font = `400 24px ${SANS}`;
  const note = id === 'summary' ? period : foot, room = f.w - 580; // the rest belongs to the address
  (ctx.measureText(note).width > room ? note.split('. ') : [note]).reverse().forEach((line, i) => ctx.fillText(line, 76, f.h - f.safe[1] - i * 32, room));
  ctx.textAlign = 'right'; ctx.fillText(HOME_URL, f.w - 76, f.h - f.safe[1]);
  return new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('empty picture')), 'image/png'));
}

function setUpSharing() {
  const S = L.share, box = $('share'), at = { id: 'summary', format: 'story', hide: true };
  const pictures = () => screens.map(s => s[0]).filter(id => !(at.hide && NAMING.includes(id)));
  const count = () => pictures().length * Object.keys(FORMATS).length;
  box.setAttribute('aria-label', S.title);
  box.innerHTML = `<div class="top"><h2>${S.title}</h2><button class="close" aria-label="${S.close}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></div>
    <div class="preview"><img alt=""></div>
    <div class="controls">
      <fieldset><legend>${S.format}</legend>${Object.entries(FORMATS).map(([k, f]) => `<label><input type="radio" name="format" value="${k}"><i style="aspect-ratio:${f.w}/${f.h}"></i><b>${S.formats[k][0]}</b><span>${S.formats[k][1]}</span></label>`).join('')}</fieldset>
      <label class="pick">${S.image}<select name="screen"></select></label>
      ${D.projects.length ? `<label class="hide"><input type="checkbox" name="hide" checked>${S.hide}</label>` : ''}
      <div class="acts"><button class="main" data-save="one">${S.one}</button><button data-save="all"></button></div>
      <p role="status"></p>
    </div>`;
  const img = box.querySelector('img'), select = box.querySelector('select'), status = box.querySelector('[role=status]'), buttons = [...box.querySelectorAll('[data-save]')];
  let ready = null, turn = 0, save = null;

  async function refresh() {
    const mine = ++turn, ids = pictures();
    if (!ids.includes(at.id)) at.id = 'summary';
    select.innerHTML = ids.map(id => `<option value="${id}"${id === at.id ? ' selected' : ''}>${L[id].name}</option>`).join('');
    box.querySelector(`[value=${at.format}]`).checked = true;
    box.querySelector('[data-save=all]').textContent = S.all(count());
    ready = null;
    await Promise.all(['400 40px "Source Serif 4"', '400 40px "Hanken Grotesk"', '600 40px "Hanken Grotesk"'].map(x => document.fonts.load(x))).catch(() => {}); // offline: fall back to system fonts
    const blob = await drawPicture(at.id, at.format, at.hide).catch(e => { console.error(e); });
    if (mine !== turn) return; // a newer choice is being drawn
    if (!blob) { status.textContent = S.failed; return; }
    URL.revokeObjectURL(img.src);
    ready = blob; img.src = URL.createObjectURL(blob); img.alt = `${L[at.id].name}, ${S.formats[at.format][0]}`;
  }
  async function everything() {
    const files = [], hide = at.hide, ids = pictures(), total = count(); // the choices as they were at the click
    for (const format of Object.keys(FORMATS)) for (const [i, id] of ids.entries()) {
      status.textContent = S.busy(files.length + 1, total);
      files.push([`${format}/${String(i + 1).padStart(2, '0')}-${id}.png`, new Uint8Array(await (await drawPicture(id, format, hide)).arrayBuffer())]);
    }
    return new Blob(zip(files), { type: 'application/zip' });
  }
  async function download(what) {
    buttons.forEach(b => { b.disabled = true; });
    try {
      const name = `claude-wrapped-${D.year}`;
      if (what === 'all') await save(`${name}.zip`, await everything());
      else await save(`${name}-${at.id}-${at.format}.png`, ready || await drawPicture(at.id, at.format, at.hide));
      status.textContent = S.saved;
    } catch (e) { status.textContent = e && e.code === 'declined' ? '' : S.failed; console.error(e); }
    buttons.forEach(b => { b.disabled = false; });
  }
  const plainSave = (filename, blob) => {
    const a = document.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const offer = how => { save = how; box.querySelector('.acts').hidden = !how; status.textContent = how ? '' : S.hold; };
  // published as an artifact, a page may only save through the host; opened from disk, it downloads by itself
  if (!window.claude) offer(plainSave);
  else { offer(null); claude.use('downloads').then(d => d && offer((filename, data) => d.save({ filename, data })), () => {}); }

  box.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'format') at.format = t.value; else if (t === select) at.id = t.value; else at.hide = t.checked;
    if (save) status.textContent = ''; // the last outcome is about the last choice
    refresh();
  });
  const outside = e => { const r = box.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-save]');
    if (b) download(b.dataset.save);
    else if (e.target.closest('.close') || (e.target === box && outside(e))) box.close();
  });
  $('pictures').onclick = () => { box.showModal(); refresh(); };
}
if (world) setUpSharing();
