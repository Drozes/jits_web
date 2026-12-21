import { chromium } from '/Users/msponagle/code/EloRated/jits_web/node_modules/playwright/index.mjs';
import fs from 'fs';
const dir = '/Users/msponagle/code/EloRated/jits_web/design/native-screens/proposals/2026-12-15-signup-looks/project';
const tmp = '/private/tmp/claude-501/s/069055864610/scratchpad/l5l6/tmp';
const shots = '/private/tmp/claude-501/s/069055864610/scratchpad/looks-shots';
fs.mkdirSync(tmp, { recursive: true });
const files = process.argv.slice(2);
const browser = await chromium.launch();
for (const f of files) {
  let html = fs.readFileSync(`${dir}/${f}.dc.html`, 'utf8');
  const m = html.match(/"\$preview":\{"width":(\d+),"height":(\d+)\}/);
  const w = +m[1], h = +m[2];
  html = html.replace('<script src="./support.js"></script>', '');
  fs.writeFileSync(`${tmp}/${f}.html`, html);
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await page.goto(`file://${tmp}/${f}.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const issues = await page.evaluate(([w, h]) => {
    const out = [];
    const root = document.querySelector('x-dc > div');
    const rr = root.getBoundingClientRect();
    if (Math.round(rr.width) !== w || Math.round(rr.height) !== h) out.push(`root ${rr.width}x${rr.height}`);
    for (const el of root.querySelectorAll('*')) {
      if (el.closest('svg') && el.tagName !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const txt = (el.textContent || '').trim().slice(0, 30);
      if (el.getAttribute('aria-hidden') !== 'true' && !el.closest('[aria-hidden="true"]') && (r.right > rr.right + 1 || r.bottom > rr.bottom + 1 || r.left < rr.left - 1))
        out.push(`out ${el.tagName} ${txt} ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible' ) out.push(`hscroll ${el.tagName} ${txt}`);
      if (['BUTTON','INPUT','P','SPAN','H1','LABEL'].includes(el.tagName) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(`textoverflow ${el.tagName} ${txt} ${el.scrollWidth}>${el.clientWidth}`);
      const cs = getComputedStyle(el);
      if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 10) out.push(`small ${txt} ${cs.fontSize}`);
    }
    const fonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family);
    return { out, fonts: [...new Set(fonts)] };
  }, [w, h]);
  await page.screenshot({ path: `${shots}/${f}.png` });
  console.log(f, w, h, JSON.stringify(issues));
  await page.close();
}
await browser.close();
