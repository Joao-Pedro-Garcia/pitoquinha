// Gera os ícones PNG do app (PWA) a partir de public/icons/icon.svg (usa Playwright/Chromium).
// Uso: node scripts/make-icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'public', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // [arquivo, tamanho, margem, fundo] — maskable: fundo cheio + área segura (o Android recorta em círculo)
  const shots = [['icon-192.png', 192, 0, 'transparent'], ['icon-512.png', 512, 0, 'transparent'], ['maskable-512.png', 512, 0.1, '#14a394'], ['apple-touch-icon.png', 180, 0, '#14a394']];
  for (const [name, size, pad, bg] of shots) {
    await page.setViewportSize({ width: size, height: size });
    const inner = Math.round(size * (1 - pad * 2));
    await page.setContent(`<html><body style="margin:0;background:${bg};display:grid;place-items:center;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body></html>`);
    await page.screenshot({ path: path.join(dir, name), omitBackground: bg === 'transparent' });
  }
  await browser.close();
  console.log('Ícones gerados em public/icons/');
})();
