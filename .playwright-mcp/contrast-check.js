async (page) => {
  await page.reload(); await page.waitForSelector('.hackathon-tile'); await page.addStyleTag({ path: 'src/sites/devpost/theme.css' });
  await page.waitForTimeout(500);
  return await page.evaluate(() => {
    const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] === undefined ? 1 : m[3] }; };
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { if (e.id==='homepage-header') return {c:{r:16,g:21,b:17,a:1},e}; if (e.id==='nearby-hackathons') return {c:{r:23,g:30,b:25,a:1},e}; const s = getComputedStyle(e); const c = parse(s.backgroundColor); if (c.a > 0.5) return { c, e, img: s.backgroundImage !== 'none' }; } return { c: { r: 255, g: 255, b: 255, a: 1 }, e: null }; };
    const fails = [];
    const seen = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none') continue;
      if (el.closest('#beacon-container')) continue;
      const fg = parse(s.color); const bg = bgOf(el);
      const size = parseFloat(s.fontSize); const bold = parseInt(s.fontWeight) >= 700;
      const large = size >= 24 || (size >= 18.66 && bold);
      const cr = ratio(fg, bg.c);
      const need = large ? 3 : 4.5;
      if (cr < need) {
        const key = el.tagName + el.className + s.color + bg.c.r;
        if (seen.has(key)) continue; seen.add(key);
        const bgEl = bg.e ? bg.e.tagName.toLowerCase() + (bg.e.id ? '#' + bg.e.id : '') + '.' + String(bg.e.className).split(' ').join('.') : 'none';
        fails.push({ el: el.tagName.toLowerCase() + '.' + String(el.className).slice(0, 40), text: n.textContent.trim().slice(0, 25), cr: +cr.toFixed(2), fg: s.color, bg: bgEl + ' ' + `${bg.c.r},${bg.c.g},${bg.c.b}`, inTile: !!el.closest('.hackathon-tile') });
      }
    }
    return { count: fails.length, fails: fails.slice(0, 40), scrollW: document.documentElement.scrollWidth, innerW: innerWidth };
  });
}
