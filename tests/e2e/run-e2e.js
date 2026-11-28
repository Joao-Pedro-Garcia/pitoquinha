// TESTE DE PONTA A PONTA com navegador real (Chromium, tela de celular Pixel 7) e IA SIMULADA
// (este ambiente não tem internet). Percorre: primeiro acesso → conversa (texto, foto, microfone)
// → flashcards pela conversa → questões → revisão → sessão de estudo com avaliação → plano,
// métodos, redação, progresso e configurações. Uso: node tests/e2e/run-e2e.js
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'pitoquinha-e2e-'));
const shots = path.join(ROOT, 'tests', 'e2e', 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const PORT = 3187; const MOCK = 3997;

const procs = [];
const start = (args, env = {}) => { const p = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }); procs.push(p); return p; };
const waitUrl = async (url) => { for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).status < 500) return; } catch {} await new Promise((r) => setTimeout(r, 200)); } throw new Error(`não subiu: ${url}`); };

let step = 0; let failed = 0; let p = null;
async function check(name, fn) {
  step++;
  try { await fn(); console.log(`  ✓ ${step}. ${name}`); }
  catch (err) { failed++; console.log(`  ✗ ${step}. ${name}\n      ${err.message.split('\n')[0]}`); await p?.screenshot({ path: path.join(shots, `falha-${step}.png`) }).catch(() => {}); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };

start(['tests/e2e/mock-ai.js', String(MOCK)]);
start(['server/index.js'], { PORT: String(PORT), PITOQUINHA_DATA_DIR: data, PITOQUINHA_LOG_CONSOLE: '0', PITOQUINHA_AUTOTUNE: '0', GROQ_BASE: `http://127.0.0.1:${MOCK}/groq`, GEMINI_BASE: `http://127.0.0.1:${MOCK}/gemini`, PITOQUINHA_JARVIS_DIR: path.join(data, 'sem-jarvis') });
await waitUrl(`http://127.0.0.1:${MOCK}/groq/models`);
await waitUrl(`http://127.0.0.1:${PORT}/api/health`);

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'], permissions: ['microphone', 'camera'] });
p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location()?.url || ''}`); });
p.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
const shot = (n) => p.screenshot({ path: path.join(shots, `${n}.png`) });
const B = `http://localhost:${PORT}`;
const text = (sel) => p.locator(sel).innerText();

console.log('\nPitoquinha — teste de ponta a ponta (IA simulada)\n');
try {
  await p.goto(`${B}/`);
  await check('primeira vez no aparelho: criar a conta do administrador', async () => {
    await p.waitForSelector('#au-name'); await shot('00-conta-admin');
    await p.fill('#au-name', 'João'); await p.fill('#au-pin', '1234'); await p.fill('#au-pin2', '1234'); await p.click('#au-go');
    await p.waitForURL(`${B}/`); await p.waitForSelector('#onboarding:not([hidden]) #ob-name');
  });
  await check('primeiro acesso mostra as boas-vindas com o logo', async () => { ok(await p.locator('.ob-logo').isVisible(), 'sem logo'); await shot('01-boas-vindas'); });
  await check('nome e objetivo (Medicina já marcada)', async () => {
    await p.fill('#ob-name', 'Helena'); await p.click('#ob-next');
    await p.waitForSelector('[data-track="medicina"].on'); await shot('02-objetivo'); await p.click('#ob-next');
  });
  await check('questionário "Como você aprende melhor?" (8 perguntas)', async () => {
    for (let i = 0; i < 8; i++) { await p.click('#ob-quiz [data-k="0"]'); await p.waitForTimeout(80); }
    await p.waitForSelector('#groq-key');
  });
  await check('conectar Groq e Gemini (chaves testadas)', async () => {
    await p.fill('#groq-key', `gsk_${'a'.repeat(40)}`); await p.click('#groq-save'); await p.waitForFunction(() => /conectado/.test(document.querySelector('#groq-state').textContent));
    await p.fill('#gem-key', `AIza${'b'.repeat(35)}`); await p.click('#gem-save'); await p.waitForFunction(() => /conectado/.test(document.querySelector('#gem-state').textContent));
    await p.click('#ob-next'); await p.click('#ob-go');
  });
  await check('início: saudação, missão de hoje e atalhos', async () => {
    await p.waitForFunction(() => /Helena/.test(document.querySelector('.hero h2')?.textContent || ''));
    ok(/Rumo à Medicina/.test(await text('#brand-sub')), 'sem trilha');
    await shot('03-inicio');
  });
  await check('conversa por texto (resposta em pedaços)', async () => {
    await p.click('.nav [data-go="chat"]');
    await p.fill('#chat-input', 'Me explica o que é mitose'); await p.click('#send-btn');
    await p.waitForFunction(() => [...document.querySelectorAll('.msg.pito')].some((m) => /Explicação simulada/.test(m.textContent)));
  });
  await check('foto da questão pela galeria → a Pitoquinha resolve', async () => {
    await p.setInputFiles('#gallery-input', path.join(ROOT, 'public/icons/icon-512.png'));
    await p.waitForSelector('#attach-preview .att img');
    await p.click('#send-btn');
    await p.waitForFunction(() => [...document.querySelectorAll('.msg.pito')].some((m) => /Matéria: Biologia/.test(m.textContent)), null, { timeout: 20000 });
    ok(await p.locator('.msg.user .thumbs img').count() >= 1, 'sem miniatura no balão');
  });
  await check('microfone: toca, fala, toca de novo → Whisper transcreve e ela responde', async () => {
    await p.click('#mic-btn'); await p.waitForTimeout(2200); await p.click('#mic-btn');
    await p.waitForFunction(() => [...document.querySelectorAll('.msg.user')].some((m) => /O que é mitose\?/.test(m.textContent)), null, { timeout: 15000 });
    await shot('04-conversa');
  });
  await check('"cria flashcards sobre mitose" pela conversa', async () => {
    await p.fill('#chat-input', 'cria flashcards sobre mitose'); await p.click('#send-btn');
    await p.waitForFunction(() => [...document.querySelectorAll('.msg.pito')].some((m) => /criei 3 flashcards/.test(m.textContent)));
    await p.waitForFunction(() => document.querySelector('#cards-badge').textContent === '3');
  });
  await check('questões: treino com correção e explicação na hora', async () => {
    await p.click('.nav [data-go="quiz"]'); await p.click('#q-go');
    await p.waitForSelector('.qcard .opt');
    await p.click('.opt[data-l="A"]'); await p.waitForSelector('.explain');
    await shot('05-questao');
    for (let i = 0; i < 4; i++) { await p.click('#q-next'); await p.click('.opt[data-l="A"]'); await p.waitForSelector('.explain'); }
    await p.click('#q-end'); await p.waitForSelector('.score-big');
  });
  await check('caderno de erros lista o que errou e deixa refazer', async () => {
    await p.click('#q-errs'); await p.waitForTimeout(500);
    const n = await p.locator('[data-redo]').count();
    const right = await p.evaluate(() => /(\d)\/5/.exec(document.body.innerText));
    ok(n >= 1 || right, 'caderno vazio sem motivo');
  });
  await check('revisão de flashcards: vira o cartão e avalia', async () => {
    await p.click('.nav [data-go="cards"]'); await p.click('#c-start');
    for (let i = 0; i < 3; i++) { await p.click('#flash'); await p.click('[data-g="bom"]'); }
    await p.waitForSelector('#c-done'); await p.click('#c-done');
    await p.waitForFunction(() => document.querySelector('#cards-badge').hidden);
  });
  await check('sessão de estudo: cronômetro, avaliação + teste rápido → salva', async () => {
    await p.click('.nav [data-go="home"]'); await p.waitForSelector('.pblock');
    await p.locator('.pblock').filter({ hasNotText: /Simulado|Revisão|Redação/ }).first().click(); await p.waitForSelector('#session:not([hidden]) .ring');
    await shot('06-sessao');
    await p.click('#ss-play'); await p.waitForTimeout(1200); await p.click('#ss-end');
    await p.click('[data-r="5"]'); await p.click('#ss-quiz-go');
    for (let i = 0; i < 3; i++) { await p.click('#ss-quiz-box .opt[data-l="A"]'); await p.click('#qq-next'); }
    await p.click('#ss-save'); await p.waitForSelector('#session[hidden]', { state: 'attached' });
    const n = await p.evaluate(async () => (await (await fetch('/api/methods')).json()).totalSessions);
    ok(n === 1, `sessões avaliadas: ${n}`);
  });
  for (const [v, sel] of [['plan', '.day'], ['methods', '.method'], ['progress', '.week'], ['settings', '#pf-save'], ['essay', '#e-text']]) {
    await check(`tela ${v}`, async () => { await p.click('.nav [data-go="more"]'); await p.click(`#view-more [data-go="${v}"]`); await p.waitForSelector(sel); await shot(`07-${v}`); });
  }
  await check('redação: corrige pelas 5 competências', async () => {
    await p.fill('#e-text', 'A saúde pública no Brasil enfrenta muitos desafios estruturais. '.repeat(12));
    await p.click('#e-go'); await p.waitForSelector('#e-result .comp');
    ok(await p.locator('#e-result .comp').count() === 5, 'faltam competências');
    ok(/720/.test(await text('#e-result .score-big')), 'nota errada');
    await shot('08-redacao');
  });
  await check('lembrete pela conversa', async () => {
    await p.click('.nav [data-go="chat"]');
    await p.fill('#chat-input', 'me lembra de revisar genética amanhã às 19h'); await p.click('#send-btn');
    await p.waitForFunction(() => [...document.querySelectorAll('.msg.pito')].some((m) => /Vou te lembrar amanhã/.test(m.textContent)));
  });
  await check('simulado ENEM (mini): questões chegam aos poucos, responde, entrega e vê o relatório', async () => {
    await p.click('.nav [data-go="quiz"]'); await p.click('#view-quiz [data-go="exam"]');
    await p.click('[data-t="mini"]'); await p.click('#ex-go');
    await p.waitForSelector('#ex-q .opt'); await shot('10-simulado');
    for (let k = 0; k < 6; k++) { await p.waitForSelector('#ex-q .opt'); await p.click('#ex-q .opt[data-l="A"]'); await p.click('#ex-next'); }
    await p.waitForFunction(() => !/criando/.test(document.querySelector('#ex-count')?.textContent || 'criando'), null, { timeout: 60000 });
    await p.click('#ex-end'); await p.click('#ex-ok');
    await p.waitForSelector('text=Nota estimada'); await shot('11-simulado-resultado');
    ok(/TRI/.test(await p.innerText('#view-exam')), 'sem o aviso da TRI');
  });
  await check('prova oficial: folha de respostas + gabarito digitado → correção por área', async () => {
    await p.click('.nav [data-go="quiz"]'); await p.click('#view-quiz [data-go="official"]');
    await p.selectOption('#of-day', '2'); await p.click('#of-new');
    await p.click('[data-n="91"][data-l="A"]'); await p.click('[data-n="92"][data-l="C"]');
    await p.fill('#of-key', '91 A 92 B 93 X'); // digitando enquanto a folha ainda se redesenha: não pode perder
    await p.waitForSelector('[data-n="92"][data-l="C"].on'); await p.waitForTimeout(300);
    ok((await p.inputValue('#of-key')) === '91 A 92 B 93 X', 'o gabarito digitado sumiu');
    await p.click('#of-key-save');
    await p.waitForSelector('text=Resultado: 1/2'); await shot('12-prova-oficial');
  });
  await check('metas e conquistas: cria meta e vê medalhas ganhas', async () => {
    await p.click('.nav [data-go="more"]'); await p.click('#view-more [data-go="progress"]');
    await p.waitForSelector('#g-new'); await p.click('#g-new');
    await p.selectOption('#g-type', 'questions'); await p.fill('#g-target', '20'); await p.click('#g-save');
    await p.waitForSelector('#pg-goals >> text=20 questões');
    await p.waitForSelector('.badge-item.on');
    await p.waitForSelector('#pg-week >> text=Semana');
    await shot('13-progresso'); await p.screenshot({ path: path.join(shots, '13b-progresso-inteiro.png'), fullPage: true });
  });
  await check('avisos: lembrete diário salvo; painel do administrador mostra as pessoas', async () => {
    await p.click('[data-go="settings"]'); await p.waitForSelector('#nt-daily');
    await p.fill('#nt-time', '07:30'); await p.dispatchEvent('#nt-time', 'change');
    await p.waitForTimeout(400);
    const s2 = await p.evaluate(async () => (await (await fetch('/api/settings')).json()).notifications);
    ok(s2.dailyTime === '07:30', `horário não salvou: ${JSON.stringify(s2)}`);
    await p.waitForSelector('#ppl-list .list-item');
  });
  await check('fechar e abrir de novo: continua logado e NÃO repete as perguntas', async () => {
    await p.reload(); await p.waitForSelector('#streak'); await p.waitForTimeout(1200);
    ok(await p.locator('#onboarding').isHidden(), 'perguntou de novo ou pediu para entrar');
    await p.click('.nav [data-go="home"]'); await p.waitForFunction(() => /Helena/.test(document.querySelector('.hero h2')?.textContent || ''));
  });
  await check('outra pessoa: cria a conta dela, sem a etapa das chaves', async () => {
    await p.click('[data-go="settings"]'); await p.waitForSelector('#acc-out');
    ok(await p.locator('#ppl-list').count() === 1 && await p.locator('#groq-key').count() === 1, 'admin deveria ver chaves e pessoas');
    await p.click('#acc-out'); await p.waitForSelector('#au-new'); await p.click('#au-new');
    await p.fill('#au-name', 'Maria'); await p.fill('#au-pin', '5678'); await p.fill('#au-pin2', '5678'); await p.click('#au-go');
    await p.waitForSelector('#onboarding:not([hidden]) #ob-name');
    ok((await p.inputValue('#ob-name')) === 'Maria', 'nome não veio da conta');
    await p.click('#ob-next'); await p.waitForSelector('#pf-main'); ok((await p.inputValue('#pf-main')) === 'uft', 'UFT não é a principal');
    await p.click('#ob-next'); await p.click('#ob-skip');
    await p.waitForSelector('#ob-go'); ok(await p.locator('#groq-key').count() === 0, 'estudante viu as chaves');
    await p.click('#ob-go'); await p.waitForSelector('.hero h2');
    await p.click('[data-go="settings"]'); await p.waitForSelector('#acc-out');
    ok(await p.locator('#groq-key').count() === 0 && await p.locator('#ppl-list').count() === 0, 'estudante vê área do administrador');
    await shot('09-config-estudante');
  });
  await check('Maria não vê nada da Helena (flashcards, sessões)', async () => {
    const r = await p.evaluate(async () => (await (await fetch('/api/methods')).json()).totalSessions);
    ok(r === 0, `Maria viu ${r} sessões`);
  });
  await check('voltar para a conta do administrador: tudo dele continua lá', async () => {
    await p.click('#acc-out'); await p.waitForSelector('#au-name');
    await p.fill('#au-name', 'joão'); await p.fill('#au-pin', '1234'); await p.click('#au-go');
    await p.waitForTimeout(1500); ok(await p.locator('#onboarding').isHidden(), 'perguntou de novo');
    await p.click('.nav [data-go="home"]'); await p.waitForFunction(() => /Helena/.test(document.querySelector('.hero h2')?.textContent || ''));
    const n = await p.evaluate(async () => (await (await fetch('/api/methods')).json()).totalSessions);
    ok(n === 1, `a sessão do administrador sumiu (${n})`);
  });
  await check('nenhum erro de JavaScript na página', async () => { ok(!errors.length, errors.join(' | ')); });
} finally {
  await browser.close();
  for (const pr of procs) pr.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${failed ? `✗ ${failed} de ${step} etapas falharam` : `✓ ${step} etapas OK`} (capturas em tests/e2e/screenshots)\n`);
process.exit(failed ? 1 : 0);
