// Run against the static site; Playwright is supplied by the review environment.
// PLAYWRIGHT_MODULE may point to an existing installation. No project dependency.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const base = process.env.PORTFOLIO_URL || 'http://127.0.0.1:8765/Portfolio/';
const output = process.env.PIXEL_REVIEW_DIR || path.join(os.tmpdir(), 'portfolio-pixel-review');
const themes = ['marino', 'dark', 'bowser', 'choco', 'light', 'default', 'pixel'];
fs.mkdirSync(output, { recursive: true });

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  const errors = [];
  const results = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(15000);
  function watch(page) {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (['error', 'warning'].includes(msg.type())) errors.push(msg.text()); });
    page.on('requestfailed', req => { if (req.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`${req.url()}: ${req.failure()?.errorText}`); });
    page.on('response', res => { if (res.status() >= 400) errors.push(`${res.status()} ${res.url()}`); });
  }
  const page = await context.newPage(); watch(page);
  async function ready(target = page) {
    await target.evaluate(() => document.fonts.ready);
    if (await target.locator('.hero-pixel-scene').isVisible()) {
      await target.locator('.hero-pixel-scene img').evaluate(img => img.decode());
    }
  }
  async function select(theme, target = page) {
    await target.locator('#themeToggleMobile').click();
    await target.locator(`.theme-item[data-theme="${theme}"] button`).click();
    assert.equal(await target.locator('html').getAttribute('data-theme'), theme);
    assert.equal(await target.evaluate(() => localStorage.getItem('portfolio-theme')), theme);
    assert.equal(await target.locator('.theme-btn[aria-pressed="true"]').count(), 1);
    assert.equal(await target.locator('#themeToggleMobile').getAttribute('aria-expanded'), 'false');
    await ready(target);
  }
  async function geometry(label) {
    const problems = await page.evaluate(() => {
      const failures = [];
      const root = document.documentElement;
      if (root.scrollWidth > innerWidth + 1) failures.push(`horizontal overflow: ${root.scrollWidth}/${innerWidth}`);
      const scene = document.querySelector('.hero-pixel-scene').getBoundingClientRect();
      const copy = document.querySelector('.hero-copy').getBoundingClientRect();
      const img = document.querySelector('.hero-pixel-scene img');
      if (scene.width > 0) {
        if (scene.left < 0 || scene.right > innerWidth + 1) failures.push('scene outside viewport');
        const ratio = img.naturalWidth / img.naturalHeight;
        if (Math.abs(scene.width - scene.height * ratio) > 1 || Math.abs(img.clientWidth - img.clientHeight * ratio) > 2) failures.push('scene cropped');
        if (copy.left < scene.right && copy.right > scene.left && copy.top < scene.bottom && copy.bottom > scene.top) failures.push('hero overlap');
        if (matchMedia('(max-width:850px)').matches && scene.top < copy.bottom) failures.push('mobile scene order');
        if (getComputedStyle(img).objectFit !== 'contain') failures.push('scene fit');
      }
      for (const el of document.querySelectorAll('main a, main button, main h1, main h2, main h3, main p, main dt, main dd')) {
        if (!el.checkVisibility()) continue;
        const box = el.getBoundingClientRect();
        if (box.left < -1 || box.right > innerWidth + 1) failures.push(`outside: ${el.tagName} ${el.textContent.slice(0, 35)}`);
      }
      return failures;
    });
    assert.deepEqual(problems, [], label);
  }
  try {
    await page.goto(base); await ready();
    assert.equal(await page.locator('h1').count(), 1);
    await page.waitForFunction(async () => (await import('./assets/js/hero-particles.js')).heroParticles?.getState().renderedFrames > 2);
    await page.evaluate(() => { window.reviewCanvas = document.querySelector('.page-particles canvas'); });
    for (const theme of themes) {
      console.log(`Checking ${theme}...`);
      await select(theme);
      assert.equal(await page.locator('.hero-pixel-scene').isVisible(), theme === 'pixel');
      assert.equal(await page.locator('.hero-portrait').isVisible(), theme !== 'pixel');
      assert.equal(await page.locator('.page-particles canvas').count(), 1);
      assert.equal(await page.locator('.particles-toggle').count(), 0);
      assert(await page.evaluate(() => window.reviewCanvas === document.querySelector('.page-particles canvas')));
      const state = await page.evaluate(async () => (await import('./assets/js/hero-particles.js')).heroParticles.getState());
      await page.waitForFunction(async n => (await import('./assets/js/hero-particles.js')).heroParticles.getState().renderedFrames > n, state.renderedFrames);
      assert.equal(await page.locator('.page-particles').evaluate(el => getComputedStyle(el).opacity), theme === 'pixel' ? '0.22' : '1');
      assert.equal(await page.locator('.page-particles').evaluate(el => getComputedStyle(el).zIndex), '-1');
      await page.reload(); await ready();
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      await page.waitForFunction(async () => (await import('./assets/js/hero-particles.js')).heroParticles?.getState().running);
      await page.evaluate(() => { window.reviewCanvas = document.querySelector('.page-particles canvas'); });
    }
    results.push('All 7 themes: selection, reload persistence, one live canvas, opacity reset, exclusive portrait/scene.');

    // Pixel -> every original theme: no geometry/typography/color residue.
    for (const theme of themes.slice(0, -1)) {
      await select('pixel'); await select(theme);
      assert.equal(await page.locator('.hero-pixel-scene').isVisible(), false);
      assert(!(await page.locator('h1').evaluate(el => getComputedStyle(el).fontFamily)).includes('Pixelify'));
    }
    await select('pixel');
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await geometry(`${width}px`);
      await page.locator('footer').scrollIntoViewIfNeeded();
      await page.locator('#hero').scrollIntoViewIfNeeded();
      await ready();
      await page.screenshot({ path: path.join(output, `pixel-${width}-viewport.png`) });
      await page.screenshot({ path: path.join(output, `pixel-${width}.png`), fullPage: true });
      await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
      await geometry(`${width}px at CSS zoom 200%`);
      await page.screenshot({ path: path.join(output, `pixel-${width}-zoom200.png`), fullPage: true });
      await page.evaluate(() => { document.documentElement.style.removeProperty('zoom'); });
    }
    // Browser page zoom changes the CSS viewport: also exercise equivalent reflow.
    for (const width of [180, 384, 720]) {
      await page.setViewportSize({ width, height: 450 });
      await geometry(`200% reflow at ${width}px CSS viewport`);
      await page.locator('#themeToggleMobile').click();
      await page.locator('.theme-item[data-theme="pixel"] button').scrollIntoViewIfNeeded();
      const option = await page.locator('.theme-item[data-theme="pixel"] button').boundingBox();
      assert(option.y >= 0 && option.y + option.height <= 450, 'Pixel option scrolls into view');
      await page.keyboard.press('Escape');
    }
    results.push('360/768/1440px, CSS zoom 200%, equivalent 180/384/720px reflow: no horizontal overflow or hero overlap/cropping.');

    await page.setViewportSize({ width: 360, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(async () => !(await import('./assets/js/hero-particles.js')).heroParticles.getState().running);
    assert.equal(await page.locator('.page-particles').isVisible(), false);
    assert.equal(await page.locator('.particles-toggle').count(), 0);
    assert.equal(await page.locator('.tech-grid.is-scrolling').count(), 0);
    assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(async () => (await import('./assets/js/hero-particles.js')).heroParticles.getState().running);
    results.push('Reduced motion and live preference changes pass; background toggle removed.');

    // Complete native Tab traversal, selector, Escape, and mobile focus trap.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('#themeToggleMobile').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.theme-btn:focus').innerText(), 'Pixel');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'default');
      assert(await page.locator('#themeToggleMobile').evaluate(el => el === document.activeElement));
      await select('pixel');
      await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
      assert(await page.locator('#themeToggleMobile').evaluate(el => el === document.activeElement));
      if (width <= 850) {
        await page.locator('#hamburger').focus(); await page.keyboard.press('Enter');
        assert(await page.locator('#mobileNavClose').evaluate(el => el === document.activeElement));
        await page.keyboard.press('Shift+Tab');
        assert(await page.locator('.mobile-nav-links a').last().evaluate(el => el === document.activeElement));
        await page.keyboard.press('Tab');
        assert(await page.locator('#mobileNavClose').evaluate(el => el === document.activeElement));
        await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
        assert(await page.locator('#sobre-mi').evaluate(el => el === document.activeElement));
        assert.equal(await page.locator('#mobileNav').isVisible(), false);
      }
      await page.locator('.skip-link').focus();
      const visited = new Set();
      for (let i = 0; i < 80; i++) {
        const item = await page.evaluate(() => {
          const el = document.activeElement;
          if (el === document.body) return null;
          const style = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return { id: [...document.querySelectorAll('a,button')].indexOf(el),
            name: el.getAttribute('aria-label') || el.textContent.trim(),
            outline: style.outlineStyle, top: box.top, bottom: box.bottom,
            hidden: el.closest('[hidden],[inert]') !== null, occluded: !el.contains(hit) };
        });
        if (item) {
          if (visited.has(item.id)) break;
          visited.add(item.id);
          assert(item.name, 'control has accessible name');
          assert(!item.hidden, 'focus not in hidden content');
          assert(!item.occluded, `focused control visible and unobscured: ${item.name}`);
          assert.notEqual(item.outline, 'none', `visible focus on ${item.name}`);
        }
        await page.keyboard.press('Tab');
      }
      const expected = await page.locator('a,button').evaluateAll(els => els.filter(el => el.checkVisibility() && !el.closest('[hidden],[inert]') && el.tabIndex >= 0).length);
      assert.equal(visited.size, expected, `complete keyboard traversal ${width}px`);
    }
    results.push('Full Tab traversal at all requested widths; selector Enter/Shift+Tab/Escape, accessible names, focus outlines, mobile focus trap and section focus pass.');

    const contrasts = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      const read = key => css.getPropertyValue(key).trim();
      const rgb = hex => hex.match(/[a-f\d]{2}/gi).map(v => parseInt(v, 16) / 255);
      const lum = hex => rgb(hex).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s,v,i) => s + v * [.2126,.7152,.0722][i], 0);
      const ratio = (a,b) => (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
      const pairs = [];
      for (const fg of ['--text','--text2','--text3','--primary','--primary2'])
        for (const bg of ['--bg','--bg2','--bg3']) pairs.push({ fg,bg,ratio:ratio(read(fg),read(bg)),min:4.5 });
      for (const fg of ['--border','--control-border'])
        for (const bg of ['--bg','--bg2','--bg3']) pairs.push({fg,bg,ratio:ratio(read(fg),read(bg)),min:3});
      // Brightest single particle over the hero, where the shader does not dim text bounds.
      const opacity = Number(getComputedStyle(document.querySelector('.page-particles')).opacity) * .95;
      const composite = rgb(read('--bg')).map((v,i) => Math.round((v + (rgb(read('--text3'))[i] - v) * opacity) * 255));
      const particleBg = '#' + composite.map(v=>v.toString(16).padStart(2,'0')).join('');
      for (const fg of ['--text','--text2','--text3','--primary'])
        pairs.push({fg,bg:'brightest hero particle',ratio:ratio(read(fg),particleBg),min:4.5});
      return pairs;
    });
    for (const pair of contrasts) assert(pair.ratio >= pair.min, JSON.stringify(pair));
    results.push(`Pixel contrast: text/accent minimum ${Math.min(...contrasts.filter(p=>p.min===4.5).map(p=>p.ratio)).toFixed(2)}:1; borders minimum ${Math.min(...contrasts.filter(p=>p.min===3).map(p=>p.ratio)).toFixed(2)}:1.`);

    // Compare original themes to HEAD with the original HTML/CSS served via routes.
    const repo = path.resolve(__dirname, '..');
    const original = file => execFileSync('git', ['-c', `safe.directory=${repo.replaceAll('\\','/')}`, 'show', `HEAD:${file}`], { cwd: repo, encoding: 'utf8' });
    const originalHTML = original('index.html'); const originalCSS = original('assets/css/style.css');
    const baseline = await context.newPage(); watch(baseline);
    await baseline.emulateMedia({ reducedMotion: 'reduce' });
    await baseline.route(base, route => route.fulfill({ contentType: 'text/html', body: originalHTML }));
    await baseline.route('**/assets/css/style.css', route => route.fulfill({ contentType: 'text/css', body: originalCSS }));
    await baseline.goto(base);
    const snapshot = target => target.evaluate(() => {
      const selectors = ['body','#navbar','.hero','h1','.hero-portrait','.btn-primary','.btn-secondary','.section-title','.about-text','.edu-card','.project-card','.project-title','.tech-item','.contact-title','footer'];
      const props = ['color','backgroundColor','fontFamily','fontSize','lineHeight','borderRadius','borderColor','boxShadow','gridTemplateColumns','width','padding'];
      return selectors.map(selector => { const s=getComputedStyle(document.querySelector(selector)); return [selector,Object.fromEntries(props.map(p=>[p,s[p]]))]; });
    });
    for (const theme of themes.slice(0,-1)) {
      await select('pixel'); await select(theme);
      await baseline.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      await baseline.evaluate(() => document.fonts.ready);
      assert.deepEqual(await snapshot(page), await snapshot(baseline), `original visual styles preserved: ${theme}`);
    }
    results.push('All 6 original themes match HEAD computed layout, palette, typography and controls after leaving Pixel.');
    await baseline.close();
    await select('pixel');
    await page.emulateMedia({ forcedColors: 'active' });
    assert.equal(await page.locator('.btn-primary').first().evaluate(el => getComputedStyle(el).borderStyle), 'solid');
    await page.emulateMedia({ forcedColors: 'none' });
    // Invalid/blocked storage and disabled JS remain usable.
    await page.evaluate(() => localStorage.setItem('portfolio-theme','invalid'));
    await page.reload(); assert.equal(await page.locator('html').getAttribute('data-theme'), 'marino');
    const blocked = await browser.newContext({ reducedMotion: 'reduce' });
    await blocked.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked','SecurityError'); } }); });
    const fallback = await blocked.newPage(); watch(fallback); await fallback.goto(base);
    await fallback.locator('#themeToggleMobile').click(); await fallback.locator('.theme-item[data-theme="pixel"] button').click();
    assert.equal(await fallback.locator('html').getAttribute('data-theme'), 'pixel');
    await blocked.close();
    const noJS = await browser.newContext({ javaScriptEnabled: false });
    const plain = await noJS.newPage(); await plain.goto(base);
    assert(await plain.locator('h1').isVisible()); assert(await plain.locator('.hero-portrait').isVisible());
    assert.equal(await plain.locator('.hero-pixel-scene').isVisible(), false);
    await noJS.close();
    results.push('Forced colors, invalid/blocked storage and no-JS fallback pass.');
    assert.deepEqual(errors, [], 'console, network and resource checks');
    results.push('No console errors/warnings, failed requests or HTTP errors under /Portfolio/.');
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ results, contrasts, errors }, null, 2));
    console.log(results.join('\n')); console.log(`Artifacts: ${output}`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
