// usage: node montage.mjs out.png width cropTop cropHeight img1 img2 ...
import fs from 'fs';
import { chromium } from '/Users/msponagle/code/EloRated/jits_web/node_modules/playwright/index.mjs';
const [out, w, ct, ch, ...imgs] = process.argv.slice(2);
const W = +w, T = +ct, Hh = +ch;
const cells = imgs.map(p => `<div style="width:${W}px;height:${Hh}px;overflow:hidden;position:relative;"><img src="file://${p}" style="position:absolute;top:${-T}px;left:0;width:${W}px;"></div>`).join('');
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: (W + 8) * imgs.length, height: Hh } });
fs.writeFileSync('/private/tmp/claude-501/s/069055864610/scratchpad/l5l6/tmp/_m.html', `<body style="margin:0;background:#888;display:flex;gap:8px;">${cells}</body>`);
await pg.goto('file:///private/tmp/claude-501/s/069055864610/scratchpad/l5l6/tmp/_m.html');
await pg.waitForTimeout(300);
await pg.screenshot({ path: out });
await b.close();
