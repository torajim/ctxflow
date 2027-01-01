// Renders the README hero images and the GitHub social preview.
// The hero only arranges real, unedited captures from docs/assets/screenshots/scenarios
// (the two merge captures are cropped on the right, where the long command line runs on).
// Usage: node scripts/readme-art/render.cjs   (needs Playwright with Chromium; Korean text
// uses the Pretendard font if it is installed, set PRETENDARD_DIR to its .otf folder otherwise)
const { createRequire } = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const shots = path.join(root, 'docs/assets/screenshots/scenarios');
const out = path.join(root, 'docs/assets');
const req = createRequire(path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'x'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = req('playwright')); }

const text = {
  en: {
    title: 'Two Claudes, two clones, nothing committed. Then the lead merges.',
    sub: "Stefano's Claude is moving login from cookies to JWT. Jimin's Claude is asked to write the web client.",
    plain: 'Plain git', ctx: 'With ctxflow',
    bad: 'No conflicts, broken login', good: 'No conflicts, login works',
    why: "<b>Why it worked:</b> Jimin's Claude saw Stefano's <b>uncommitted</b> code and built on it.",
    tagline: "Every teammate's Claude sees what the others are building, <em>uncommitted code included</em>.",
    blurb: 'A Claude Code plugin that syncs context and in-progress diffs through your git remote, so parallel branches still fit together when you merge.',
  },
  ko: {
    title: 'Claude 둘, 클론 둘, 커밋은 아직 없음. 그리고 리드가 머지합니다.',
    sub: 'Stefano의 Claude는 로그인을 쿠키에서 JWT로 바꾸는 중이고, Jimin의 Claude는 웹 클라이언트를 만들라는 요청을 받습니다.',
    plain: 'git만 사용', ctx: 'ctxflow 사용',
    bad: '충돌 없음, 로그인 고장', good: '충돌 없음, 로그인 정상',
    why: '<b>비결:</b> Jimin의 Claude가 Stefano의 <b>커밋하지 않은</b> 코드를 보고 그 위에서 작업했습니다.',
  },
};
const themes = {
  light: { bg: 'linear-gradient(135deg,#eef0ff 0%,#f6eefe 100%)', h: '#1e1b4b', sub: '#4b5563', body: '#1f2937', shadow: 'rgba(30,27,75,.18)' },
  dark: { bg: 'linear-gradient(135deg,#161b2e 0%,#201634 100%)', h: '#eef0ff', sub: '#a5adbd', body: '#e5e7eb', shadow: 'rgba(0,0,0,.45)' },
};

function fontFace() {
  const dirs = [process.env.PRETENDARD_DIR, '/usr/share/fonts/opentype/pretendard', path.join(os.homedir(), '.fonts')].filter(Boolean);
  for (const d of dirs) {
    const f = path.join(d, 'Pretendard-Regular.otf');
    if (fs.existsSync(f)) {
      return ['Regular:400', 'SemiBold:600', 'Bold:700'].map((w) => {
        const [n, wt] = w.split(':');
        return `@font-face{font-family:Pretendard;font-weight:${wt};src:url(file://${path.join(d, `Pretendard-${n}.otf`)})}`;
      }).join('');
    }
  }
  return '';
}

function crop(file, width) {
  // Show the left `width` pixels of a capture, at its natural scale.
  return `<div class="crop" style="--w:${width}"><img src="file://${path.join(shots, file)}"></div>`;
}

function hero(lang, theme) {
  const t = text[lang], c = themes[theme];
  // The two merge captures were rendered at different scales (2980 vs 3678 px for the same
  // command line), so crop them to the same amount of text: 1100 and 1357 px.
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fontFace()}
body{margin:0;font-family:Inter,Pretendard,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif}
.wrap{width:1400px;padding:44px;box-sizing:border-box;background:${c.bg};border-radius:28px}
h1{margin:0 0 8px;font-size:34px;color:${c.h};letter-spacing:-.4px}
.sub{margin:0 0 30px;font-size:20px;color:${c.sub}}
.cols{display:flex;gap:28px;margin-bottom:30px}.col{flex:1;min-width:0}
.pill{display:inline-block;padding:7px 14px;border-radius:999px;font-weight:700;font-size:17px;color:#fff;margin-bottom:12px}
.bad{background:#dc2626}.good{background:linear-gradient(90deg,#6366f1,#a855f7)}
.verdict{font-size:19px;font-weight:600;color:${c.body};margin:0 0 12px 10px;display:inline-block}
.crop{position:relative;border-radius:14px;overflow:hidden;box-shadow:0 10px 30px ${c.shadow};aspect-ratio:auto}
.crop img{display:block;height:auto}
.crop:after{content:"";position:absolute;top:0;right:0;bottom:0;width:60px;background:linear-gradient(90deg,rgba(30,30,46,0),#1e1e2e)}
.why{display:flex;gap:20px;align-items:flex-start}
.why .lbl{flex:0 0 190px;word-break:keep-all;font-size:17px;color:${c.body};line-height:1.45;padding-top:4px}
.why img{flex:1;min-width:0;width:100%;border-radius:14px;box-shadow:0 10px 30px ${c.shadow}}
</style></head><body><div class="wrap">
<h1>${t.title}</h1><p class="sub">${t.sub}</p>
<div class="cols">
<div class="col"><span class="pill bad">${t.plain}</span><span class="verdict">${t.bad}</span>${crop('s1-plain-lead.png', 1100)}</div>
<div class="col"><span class="pill good">${t.ctx}</span><span class="verdict">${t.good}</span>${crop('s1-ctx-lead.png', 1357)}</div>
</div>
<div class="why"><div class="lbl">${t.why}</div><img src="file://${path.join(shots, 's1-ctx-jimin.png')}"></div>
</div>
</body></html>`;
}

function social() {
  const t = text.en;
  const logo = fs.readFileSync(path.join(out, 'ctxflow-logo-light.svg'), 'utf8');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{margin:0}
.card{width:1280px;height:640px;box-sizing:border-box;padding:70px 90px;background:${themes.light.bg};font-family:Inter,sans-serif;display:flex;flex-direction:column;justify-content:center}
.logo svg{width:470px;height:auto;display:block;margin-left:-6px}
h1{font-size:46px;line-height:1.18;color:#1e1b4b;margin:38px 0 18px;letter-spacing:-.6px;font-weight:700}
h1 em{font-style:normal;background:linear-gradient(90deg,#6366f1,#a855f7);-webkit-background-clip:text;color:transparent}
p{font-size:24px;line-height:1.45;color:#4b5563;margin:0 0 34px;max-width:1040px}
code{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:21px;background:#1e1e2e;color:#e5e7eb;padding:14px 20px;border-radius:12px;align-self:flex-start}
code span{color:#a5b4fc}
</style></head><body><div class="card"><div class="logo">${logo}</div>
<h1>${t.tagline}</h1><p>${t.blurb}</p>
<code><span>$</span> claude plugin install ctxflow --marketplace torajim/ctxflow</code></div></body></html>`;
}

(async () => {
  const browser = await chromium.launch();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'readme-art-'));
  async function shot(html, file, sel, width, height) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
    const f = path.join(tmp, 'p.html');
    fs.writeFileSync(f, html);
    await page.goto('file://' + f);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
      // Scale each cropped capture so its left --w pixels fill the box.
      for (const el of document.querySelectorAll('.crop')) {
        const img = el.querySelector('img'), w = +getComputedStyle(el).getPropertyValue('--w');
        img.style.width = (img.naturalWidth * el.clientWidth / w) + 'px';
      }
    });
    await page.waitForTimeout(200);
    await (await page.$(sel)).screenshot({ path: path.join(out, file), omitBackground: true });
    await page.close();
    console.log('wrote docs/assets/' + file);
  }
  for (const lang of ['en', 'ko']) for (const theme of ['light', 'dark'])
    await shot(hero(lang, theme), `hero-${lang}-${theme}.png`, '.wrap', 1400, 900);
  // GitHub's social preview is 1280x640; render it at 1x.
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
  const f = path.join(tmp, 's.html'); fs.writeFileSync(f, social());
  await page.goto('file://' + f); await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(out, 'social-preview.png') });
  console.log('wrote docs/assets/social-preview.png');
  await browser.close();
})();
