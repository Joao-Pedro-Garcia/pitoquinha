// Estudos: métodos adaptativos, domínio por assunto, flashcards (SM-2), questões e caderno de
// erros, plano semanal, redação, pedidos pela conversa e as chaves do JARVIS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setupTestEnv, mockFetch } from './helpers/setup.js';

setupTestEnv('study');
const { METHODS, methodIds, priorsFromQuiz, STYLE_QUIZ } = await import('../server/study/methods.js');
const learner = await import('../server/study/learner.js');
const cards = await import('../server/study/flashcards.js');
const quiz = await import('../server/study/quiz.js');
const { BANK } = await import('../server/study/bank.js');
const planner = await import('../server/study/planner.js');
const profile = await import('../server/study/profile.js');
const essay = await import('../server/study/essay.js');
const { SUBJECTS, guessSubject, subjectsOfArea } = await import('../server/study/catalog.js');
const { parseJSON } = await import('../server/study/ai.js');
const { processInput, detectMode, speechFrom } = await import('../server/brain/brain.js');
const tasks = await import('../server/modules/tasks/tasks.js');

test('são exatamente 10 métodos, cada um com passo a passo e instrução para a tutora', () => {
  assert.equal(methodIds().length, 10);
  for (const m of Object.values(METHODS)) { assert.ok(m.steps.length >= 3); assert.ok(m.tutor.length > 40); assert.ok(m.minutes > 0); }
});

test('questionário de estilo → pontos iniciais entre 0 e 1 (o maior vira 1)', () => {
  const p = priorsFromQuiz(STYLE_QUIZ.map(() => 0));
  assert.equal(Math.max(...Object.values(p)), 1);
  assert.ok(Object.values(p).every((v) => v >= 0 && v <= 1));
  assert.ok(p.pomodoro > p.feynman, 'quem se distrai com o celular começa pelo Pomodoro');
});

test('descoberta: recomenda primeiro os métodos ainda não testados, sem repetir', () => {
  learner._reset();
  learner.setStyleQuiz(STYLE_QUIZ.map(() => 0));
  const first = learner.recommendMethods(10);
  assert.equal(new Set(first).size, 10);
  assert.equal(first[0], 'pomodoro', 'o palpite do questionário decide a ordem');
  assert.equal(learner.methodRanking().discovery, true);
});

test('o método que dá resultado sobe no ranking; o que não funciona desce', () => {
  learner._reset();
  for (let i = 0; i < 4; i++) learner.recordSession({ method: 'feynman', subject: 'biologia', topic: 'Genética e hereditariedade', minutes: 40, rating: 5, quiz: { correct: 3, total: 3 } });
  for (let i = 0; i < 4; i++) learner.recordSession({ method: 'cornell', subject: 'biologia', minutes: 40, rating: 2, quiz: { correct: 0, total: 3 } });
  const r = learner.methodRanking();
  assert.equal(r.methods[0].id, 'feynman');
  assert.equal(r.methods.at(-1).id, 'cornell');
  assert.equal(r.methods[0].confidence, 'alta');
  assert.equal(r.methods[0].accuracy, 100);
  assert.match(learner.contextForAI(), /Técnica Feynman/);
});

test('sessão sem nota nem teste só soma minutos (não "ensina" nada sobre o método)', () => {
  learner._reset();
  learner.recordSession({ method: 'pomodoro', minutes: 25 });
  const m = learner.methodRanking().methods.find((x) => x.id === 'pomodoro');
  assert.equal(m.n, 0); assert.equal(m.minutes, 25);
  assert.throws(() => learner.recordSession({ method: 'inexistente' }), /Método inválido/);
});

test('domínio por assunto: acertos recentes pesam mais; fracos aparecem na lista', () => {
  learner._reset();
  for (let i = 0; i < 4; i++) learner.recordAnswer('quimica', 'Estequiometria e cálculos químicos', false);
  for (let i = 0; i < 4; i++) learner.recordAnswer('biologia', 'Citologia (célula)', true);
  const s = learner.masterySummary();
  assert.ok(s.subjects.find((x) => x.subject === 'biologia').mastery > 80);
  assert.ok(s.subjects.find((x) => x.subject === 'quimica').mastery < 25);
  assert.equal(s.weak[0].topic, 'Estequiometria e cálculos químicos');
  assert.equal(s.areas.find((a) => a.area === 'natureza').seen, 8);
  assert.equal(learner.recordAnswer('materia-falsa', 'x', true), null);
});

test('sequência de dias (🔥): conta dias seguidos e não quebra antes de acabar o dia', () => {
  learner._reset();
  const day = 86400000; const now = new Date('2026-11-28T15:00:00-03:00');
  for (const d of [3, 2, 1]) learner.recordSession({ method: 'pomodoro', minutes: 30, now: new Date(now.getTime() - d * day) });
  assert.equal(learner.streakInfo(now).streak, 3, 'hoje ainda não estudou: sequência mantida');
  learner.recordSession({ method: 'pomodoro', minutes: 30, now });
  assert.equal(learner.streakInfo(now).streak, 4);
  assert.equal(learner.streakInfo(now).week.length, 7);
});

test('flashcards (SM-2): errou volta amanhã; acertando, o intervalo cresce', () => {
  const now = new Date('2026-11-28T12:00:00Z');
  let c = { ef: 2.5, interval: 0, reps: 0, lapses: 0 };
  c = cards.schedule(c, 4, now); assert.equal(c.interval, 1);
  c = cards.schedule(c, 4, now); assert.equal(c.interval, 3);
  c = cards.schedule(c, 5, now); assert.ok(c.interval >= 7);
  const before = c.interval;
  c = cards.schedule(c, 1, now); assert.equal(c.interval, 1); assert.equal(c.lapses, 1); assert.ok(before > 1);
  assert.ok(c.ef >= 1.3);
});

test('flashcards: criar, não duplicar, revisar pelo botão e contar os do dia', () => {
  const a = cards.add({ front: 'Qual organela faz a respiração celular?', back: 'Mitocôndria.', subject: 'biologia' });
  assert.throws(() => cards.add({ front: 'qual organela faz a respiração celular?', back: 'x' }), /Já existe/);
  assert.throws(() => cards.add({ front: '', back: 'x' }), /frente e verso/);
  assert.ok(cards.stats().due >= 1);
  const r = cards.review(a.id, 'facil');
  assert.ok(Date.parse(r.due) > Date.now());
  assert.throws(() => cards.review(a.id, 'talvez'), /inválida/);
  assert.equal(cards.addMany([{ front: 'P1?', back: 'R1' }, { front: 'P1?', back: 'R1' }, { front: 'P2?', back: 'R2' }]).length, 2);
});

test('banco próprio: toda questão tem 5 alternativas distintas, gabarito A–E e explicação', () => {
  assert.ok(BANK.length >= 20);
  for (const q of BANK) {
    assert.equal(q.options.length, 5, q.statement.slice(0, 40));
    assert.equal(new Set(q.options).size, 5);
    assert.match(q.answer, /^[A-E]$/);
    assert.ok(q.explanation.length > 20);
    assert.ok(SUBJECTS[q.subject], q.subject);
    assert.ok(quiz.validQuestion(q));
  }
});

test('embaralhar alternativas mantém o gabarito certo e corrige letras citadas na explicação', () => {
  const q = { statement: 'x'.repeat(30), options: ['certa', 'b', 'c', 'd', 'e'], answer: 'A', explanation: 'A alternativa A está certa; a alternativa B erra.' };
  for (let i = 0; i < 20; i++) {
    const s = quiz.shuffleOptions(q);
    assert.equal(s.options['ABCDE'.indexOf(s.answer)], 'certa');
    assert.match(s.explanation, new RegExp(`alternativa ${s.answer} está certa`));
  }
});

test('questão da IA incompleta (4 alternativas, sem gabarito, repetidas) é descartada; letras na frente são limpas', () => {
  assert.equal(quiz.validQuestion({ statement: 'Enunciado longo o bastante aqui', options: ['a', 'b', 'c', 'd'], answer: 'A' }), null);
  assert.equal(quiz.validQuestion({ statement: 'Enunciado longo o bastante aqui', options: ['a', 'b', 'c', 'd', 'e'], answer: '' }), null);
  assert.equal(quiz.validQuestion({ statement: 'Enunciado longo o bastante aqui', options: ['a', 'a', 'c', 'd', 'e'], answer: 'B' }), null);
  const ok = quiz.validQuestion({ statement: 'Enunciado longo o bastante aqui', options: ['A) um', 'B) dois', 'C) três', 'D) quatro', 'E) cinco'], answer: 'c)' });
  assert.deepEqual(ok.options, ['um', 'dois', 'três', 'quatro', 'cinco']);
  assert.equal(ok.answer, 'C');
});

test('sem IA: gerar questões usa o banco próprio e avisa (não inventa que foi a IA)', async () => {
  const r = await quiz.generate({ subject: 'matematica', n: 3 });
  assert.equal(r.source, 'banco');
  assert.match(r.warning, /banco próprio/);
  assert.equal(r.questions.length, 3);
  assert.ok(r.questions.every((q) => q.subject === 'matematica' && !('answer' in q)), 'o gabarito não vai para a tela antes da resposta');
});

test('responder: errou → caderno de erros; acertou 2× seguidas no caderno → sai; só a 1ª conta no domínio', async () => {
  learner._reset();
  const { questions } = await quiz.generate({ subject: 'fisica', n: 1 });
  const q = questions[0];
  const full = quiz.getQuestion(q.id);
  assert.ok(full);
  const wrongLetter = ['A', 'B', 'C', 'D', 'E'].find((l) => l !== quizAnswer(q.id));
  const r1 = quiz.answer(q.id, wrongLetter);
  assert.equal(r1.correct, false); assert.equal(r1.inErrors, true); assert.ok(r1.explanation);
  assert.ok(quiz.errorNotebook().some((e) => e.qid === q.id));
  quiz.answer(q.id, quizAnswer(q.id), { countForMastery: false });
  const r3 = quiz.answer(q.id, quizAnswer(q.id), { countForMastery: false });
  assert.equal(r3.inErrors, false);
  assert.equal(learner.topicMastery().find((t) => t.subject === 'fisica').seen, 1);
  assert.throws(() => quiz.answer(q.id, 'Z'), /A a E/);
});
function quizAnswer(id) { return JSON.parse(fs.readFileSync(path.join(process.env.PITOQUINHA_DATA_DIR, 'questions.json'), 'utf8')).items.find((x) => x.id === id).answer; }

test('com IA (Groq simulado): cria questões novas, embaralha e marca a origem', async () => {
  process.env.GROQ_API_KEY = 'gsk_teste_1234567890abcdefghijklmn';
  const json = { questions: [{ statement: 'Texto-base sobre ecologia e um comando claro.', options: ['certa', 'b', 'c', 'd', 'e'], answer: 'A', explanation: 'Porque sim.', topic: 'Ecologia e meio ambiente' }, { statement: 'curta', options: [] }] };
  const m = mockFetch([['/models', () => new Response(JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile' }] }))], ['/chat/completions', () => new Response(JSON.stringify({ choices: [{ message: { content: `Aqui está:\n\`\`\`json\n${JSON.stringify(json)}\n\`\`\`` } }] }))]]);
  try {
    const r = await quiz.generate({ subject: 'biologia', n: 2 });
    assert.equal(r.source, 'ia');
    assert.equal(r.questions.length, 1, 'a questão quebrada foi descartada');
    assert.equal(r.questions[0].topic, 'Ecologia e meio ambiente');
  } finally { m.restore(); delete process.env.GROQ_API_KEY; }
});

test('ler JSON da IA: com cercas ```, texto antes e vírgula sobrando', () => {
  assert.deepEqual(parseJSON('Claro!\n```json\n{"a":[1,2,],}\n```'), { a: [1, 2] });
  assert.throws(() => parseJSON('sem json'), /formato/);
});

test('plano semanal (Medicina): revisão todo dia, redação 2×, simulado, Natureza na frente e métodos variados na descoberta', () => {
  learner._reset();
  profile.updateProfile({ track: 'medicina', hoursPerDay: 4, studyDays: [1, 2, 3, 4, 5, 6] });
  const w = planner.buildWeek();
  assert.equal(w.days.length, 6);
  const all = w.days.flatMap((d) => d.blocks);
  for (const d of w.days) { assert.equal(d.blocks.reduce((s, b) => s + b.minutes, 0), 240); assert.equal(d.blocks[0].kind, 'review'); }
  assert.equal(all.filter((b) => b.kind === 'essay').length, 2);
  assert.equal(all.filter((b) => b.kind === 'simulado').length, 1);
  const mins = (ids) => all.filter((b) => ids.includes(b.subject)).reduce((s, b) => s + b.minutes, 0);
  assert.ok(mins(['biologia', 'quimica', 'fisica']) > mins(['historia', 'geografia', 'filosofia', 'sociologia']) * 2);
  const studyMethods = new Set(all.filter((b) => b.kind === 'study').map((b) => b.method));
  assert.equal(studyMethods.size, 8, 'testa todos os métodos de bloco na primeira semana');
  assert.ok(!all.some((b) => b.subject === 'artes'));
});

test('plano: trocar para Direito muda a ênfase (Humanas sobe)', () => {
  profile.updateProfile({ track: 'direito' });
  const all = planner.buildWeek().days.flatMap((d) => d.blocks);
  const mins = (ids) => all.filter((b) => ids.includes(b.subject)).reduce((s, b) => s + b.minutes, 0);
  assert.ok(mins(['historia', 'geografia', 'filosofia', 'sociologia']) > mins(['fisica', 'quimica']));
  profile.updateProfile({ track: 'medicina' });
});

test('plano com 1 hora por dia ainda cabe (revisão + 1 bloco) e respeita dias de descanso', () => {
  profile.updateProfile({ hoursPerDay: 1, studyDays: [1, 3, 5] });
  const w = planner.buildWeek();
  assert.deepEqual(w.days.map((d) => d.weekday), [1, 3, 5]);
  for (const d of w.days) assert.ok(d.blocks.reduce((s, b) => s + b.minutes, 0) <= 60);
  profile.updateProfile({ hoursPerDay: 4, studyDays: [1, 2, 3, 4, 5, 6] });
});

test('perfil: valida tudo (curso, datas, horas) e calcula os dias até a prova', () => {
  const p = profile.updateProfile({ studentName: '<b>Helena</b>', track: 'inexistente', examDate: '07/11/2027', hoursPerDay: 99, targets: ['ufpi', 'hack'], language: 'espanhol' });
  assert.equal(p.studentName, 'bHelena/b');
  assert.equal(p.track, 'medicina');
  assert.equal(p.examDate, '');
  assert.equal(p.hoursPerDay, 14);
  assert.deepEqual(p.targets, ['uft', 'ufpi'], 'a prova principal (UFT) sempre fica na lista');
  assert.equal(profile.daysToExam({ examDate: '2026-12-08' }, new Date('2026-11-28T12:00:00-03:00')), 10);
  assert.ok(subjectsOfArea('linguagens', p).includes('espanhol'));
  assert.ok(!subjectsOfArea('linguagens', p).includes('ingles'));
  profile.updateProfile({ language: 'ingles', studentName: 'Helena' });
});

test('matéria provável de uma pergunta', () => {
  assert.equal(guessSubject('como calcular a concentracao molar de uma solucao'), 'quimica');
  assert.equal(guessSubject('o que e mitose e meiose'), 'biologia');
  assert.equal(guessSubject('qual a probabilidade de tirar cara'), 'matematica');
  assert.equal(guessSubject('oi tudo bem'), null);
});

test('redação: notas arredondadas para 0/40/…/200, soma correta e correção incompleta recusada', () => {
  const r = essay.normalizeCorrection({ competencias: [{ nota: 170 }, { nota: 200 }, { nota: 95 }, { nota: 300 }, { nota: -5 }], intervencao: { agente: true } });
  assert.deepEqual(r.competencias.map((c) => c.nota), [160, 200, 80, 200, 0]);
  assert.equal(r.total, 640);
  assert.equal(r.intervencao.agente, true); assert.equal(r.intervencao.detalhamento, false);
  assert.throws(() => essay.normalizeCorrection({ competencias: [{ nota: 100 }] }), /incompleta/);
});

test('redação muito curta é recusada antes de gastar a IA', async () => {
  await assert.rejects(essay.correct({ text: 'curta demais' }), /muito curta/);
  await assert.rejects(essay.correct({}), /Escreva a redação/);
});

test('conversa: "me lembra de… amanhã às 19h" cria o lembrete com horário', async () => {
  const r = await processInput('me lembra de revisar genética amanhã às 19h', { sessionId: 'cmd1' });
  assert.equal(r.intent, 'task.add');
  assert.match(r.text, /amanhã às 19/);
  assert.ok(tasks.list().some((t) => /Revisar genetica/i.test(t.text) && t.dueAt));
});

test('conversa: "me dá 3 questões de genética" abre a tela de questões com o assunto', async () => {
  const r = await processInput('me dá 3 questões de genética', { sessionId: 'cmd2' });
  assert.equal(r.intent, 'study.quiz');
  assert.deepEqual({ panel: r.ui.panel, subject: r.ui.subject, n: r.ui.n }, { panel: 'quiz', subject: 'biologia', n: 3 });
});

test('conversa: "o que eu estudo hoje?" responde com o plano do dia', async () => {
  const r = await processInput('o que eu estudo hoje?', { sessionId: 'cmd3' });
  assert.equal(r.intent, 'plan.today');
});

test('conversa sem IA: explica como ligar (grátis) e não finge responder', async () => {
  const r = await processInput('me explica fotossíntese', { sessionId: 'cmd4' });
  assert.equal(r.intent, 'conversation.noai');
  assert.match(r.text, /Groq/);
  assert.equal(r.subject, 'biologia');
});

test('tom: ansiedade → acolher; emergência → números de ajuda sempre aparecem', async () => {
  assert.equal(detectMode('to muito ansiosa, acho que nao vou conseguir passar'), 'desabafo');
  assert.equal(detectMode('me explica estequiometria'), 'estudo');
  const r = await processInput('socorro, emergência', { sessionId: 'cmd5' });
  assert.match(r.text, /192/);
});

test('fala: sem markdown e emojis; texto longo corta numa frase e avisa', () => {
  assert.equal(speechFrom('**Mitose** é 🧬 divisão.'), 'Mitose é divisão.');
  const long = 'Frase completa aqui. '.repeat(200);
  const s = speechFrom(long, 300);
  assert.ok(s.length < 340); assert.match(s, /O resto está na tela\.$/);
});

test('chaves do JARVIS: acha no celular, lê sem mexer e importa testando de verdade', async () => {
  const jdir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-fake-'));
  fs.mkdirSync(path.join(jdir, 'data'));
  const key = crypto.randomBytes(32);
  fs.writeFileSync(path.join(jdir, 'data', '.secret.key'), key.toString('hex'));
  const enc = (plain) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]); return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }; };
  const file = path.join(jdir, 'data', 'ai-online.json');
  fs.writeFileSync(file, JSON.stringify({ groq: { key: enc('gsk_chaveDoJarvis1234567890abcdef'), model: 'llama-3.3-70b-versatile' }, gemini: { key: enc('AIzaChaveDoJarvis_1234567890abcdefgh') } }));
  const before = fs.readFileSync(file, 'utf8');
  process.env.PITOQUINHA_JARVIS_DIR = jdir;
  const jk = await import('../server/core/jarvis-keys.js');
  assert.deepEqual(jk.find(), { found: true, dir: jdir, groq: true, gemini: true });
  const m = mockFetch([['groq', () => new Response(JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile' }] }))], ['generativelanguage', () => new Response(JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] }))]]);
  try {
    const r = await jk.importKeys();
    assert.equal(r.groq, 'llama-3.3-70b-versatile');
    assert.equal(r.gemini, 'gemini-2.5-flash');
  } finally { m.restore(); delete process.env.PITOQUINHA_JARVIS_DIR; }
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'o JARVIS não foi alterado');
  const groq = await import('../server/brain/ai/groq.js');
  assert.equal(groq.storedKey(), 'gsk_chaveDoJarvis1234567890abcdef');
  const mine = fs.readFileSync(path.join(process.env.PITOQUINHA_DATA_DIR, 'ai-online.json'), 'utf8');
  assert.ok(!mine.includes('gsk_chaveDoJarvis'), 'na Pitoquinha a chave fica criptografada');
  groq.removeKey(); (await import('../server/brain/ai/gemini.js')).removeKey();
});

test('conferência: questão cujo gabarito outra IA não confirma é descartada; pede questões extras para compensar', async () => {
  process.env.GROQ_API_KEY = 'gsk_teste_1234567890abcdefghijklmn';
  const mk = (t) => ({ statement: `Texto-base ${t} com um comando claro e completo.`, options: ['certa', 'b', 'c', 'd', 'e'], answer: 'A', explanation: 'x', topic: 'Óptica' });
  let call = 0; let asked = '';
  const m = mockFetch([['/models', () => new Response(JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile' }] }))], ['/chat/completions', (u, o) => {
    call++;
    const body = JSON.parse(o.body);
    const user = body.messages.at(-1).content;
    if (call === 1) { asked = user; return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions: [mk('um'), mk('dois'), mk('tres')] }) } }] })); }
    // revisora: acerta a 1ª e a 3ª, erra a 2ª
    const letters = [...user.matchAll(/Questão (\d+):[\s\S]*?(?=Questão \d+:|$)/g)].map((b) => (b[0].match(/([A-E])\) certa/) || [])[1]);
    const respostas = letters.map((l, i) => ({ i, letra: i === 1 ? (l === 'A' ? 'B' : 'A') : l }));
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ respostas }) } }] }));
  }]]);
  try {
    const r = await quiz.generate({ subject: 'fisica', n: 2 });
    assert.match(asked, /Crie 3 questão/, 'pediu 1 a mais');
    assert.equal(r.questions.length, 2);
    assert.deepEqual(r.verified, { kept: 2, dropped: 1 });
    assert.ok(r.questions.every((q) => q.verified === true));
    assert.ok(!r.questions.some((q) => /dois/.test(q.statement)), 'a de gabarito duvidoso saiu');
  } finally { m.restore(); delete process.env.GROQ_API_KEY; }
});
