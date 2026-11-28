// ESTUDANTE SIMULADO — centenas de frases do jeito que um vestibulando fala com a Pitoquinha
// (com gíria, sem acento, com erro de digitação, ditado no microfone). Cada uma tem o que ela
// DEVERIA entender. Quando uma falha aqui, a Pitoquinha entende errado na vida real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestEnv } from './helpers/setup.js';

setupTestEnv('student-sim');
const { classify } = await import('../server/brain/router.js');
const { detectMode } = await import('../server/brain/brain.js');
const { guessSubject } = await import('../server/study/catalog.js');
const { normalize } = await import('../server/core/text.js');

function check(cases, fn) {
  const fails = [];
  for (const c of cases) { const why = fn(c); if (why) fails.push(`  "${c[0]}" → ${why}`); }
  assert.equal(fails.length, 0, `\n${fails.length} de ${cases.length} frases entendidas errado:\n${fails.join('\n')}`);
}

// ---------------------------------------------------------------- pedidos
const REMINDERS = [
  'me lembra de revisar genética amanhã às 19h', 'me lembre de estudar quimica amanha as 7', 'lembra eu de fazer a redação sábado de manhã',
  'pitoquinha me avisa daqui 30 minutos pra fazer pausa', 'me avisa em 1 hora pra voltar a estudar', 'Oi Pitoquinha, me lembra de beber água às 15h',
  'coloca um lembrete pra amanhã às 8 de fazer simulado', 'cria um lembrete de revisar os flashcards hoje à noite', 'me lembra que tenho prova de física sexta',
  'lembrar de ver o edital da UFT amanhã', 'me lembra de estudar matematica todo dia as 18h', 'avisa me as 21h pra dormir cedo', 'por favor me lembra de pagar a inscrição do enem amanhã',
  'bota um alarme pra 6 da manhã', 'agenda um lembrete de estudar biologia na segunda',
].map((t) => [t, 'reminder']);
const NOT_REMINDERS = [
  'me ajuda a lembrar a tabela periódica', 'como lembrar as funções orgânicas?', 'tem algum jeito de lembrar as fórmulas de física?', 'você lembra o que eu te falei ontem?',
  'qual o macete pra lembrar as competências da redação', 'lembrei que tenho dúvida em logaritmo',
].map((t) => [t, 'chat']);

const CARDS = [
  ['cria flashcards sobre ciclo de krebs', { topic: 'ciclo de krebs' }], ['faz uns flashcards de genética', { topic: 'genetica' }], ['gera 10 flashcards de citologia', { n: 10 }],
  ['transforma isso em flashcards', { fromLast: true }], ['cria flashcards disso', { fromLast: true }], ['flashcards disso', { fromLast: true }],
  ['quero flashcards de estequiometria', { topic: 'estequiometria' }], ['monta cartões sobre era vargas', { topic: 'era vargas' }], ['me da uns cards de funções orgânicas', {}],
  ['faz flash cards da aula de hoje', {}], ['pitoquinha cria flashcards sobre leis de newton por favor', { topic: 'leis de newton' }],
].map(([t, x]) => [t, 'cards', x]);

const QUIZ = [
  ['me dá 5 questões de genética', { n: 5, subject: 'biologia' }], ['me da 3 questoes de fisica', { n: 3, subject: 'fisica', topic: null }], ['quero treinar porcentagem', { subject: 'matematica' }],
  ['bora fazer questão de biologia', { subject: 'biologia', topic: null }], ['manda umas questões de química orgânica', { subject: 'quimica' }], ['quero 10 exercícios de regra de três', { n: 10, subject: 'matematica' }],
  ['me testa em história do brasil', { subject: 'historia' }], ['preciso praticar estequiometria', { subject: 'quimica' }], ['me passa duas questoes de geografia', { n: 2, subject: 'geografia' }],
  ['vamos resolver questões de matemática', { subject: 'matematica', topic: null }], ['quero fazer questoes estilo enem de ecologia', { subject: 'biologia' }],
  ['me dá uma questão difícil de eletricidade', { n: 1, subject: 'fisica' }], ['quero treinar interpretação de texto', { subject: 'portugues' }], ['me testa', {}],
  ['quero treinar ciências da natureza', { area: 'natureza' }], ['bora treinar humanas', { area: 'humanas' }],
].map(([t, x]) => [t, 'quiz', x]);

const EXAM = [
  ['quero fazer um simulado', { type: null }], ['bora um simulado de natureza', { type: 'natureza' }], ['faz um simulado do segundo dia', { type: 'dia2' }],
  ['quero simulado do 1 dia do enem', { type: 'dia1' }], ['me da um mini simulado', { type: 'mini' }], ['simulado de matemática', { type: 'matematica' }],
].map(([t, x]) => [t, 'exam', x]);
const NOT_EXAM = [['como funciona o simulado?', 'chat'], ['o que é o simulado do enem', 'chat']];

const PLAN = ['o que eu estudo hoje?', 'o que tem pra hoje', 'qual minha missão de hoje', 'meu plano da semana', 'o que eu tenho que estudar agora', 'meu cronograma', 'o que falta estudar hoje', 'qual o meu próximo bloco?'].map((t) => [t, 'plan']);
const PROGRESS = ['como eu to indo?', 'como estou me saindo', 'meu desempenho', 'quantos dias seguidos eu tenho', 'onde eu estou mais fraca', 'meus pontos fracos', 'o que eu preciso melhorar?', 'quantas questões eu já fiz'].map((t) => [t, 'progress']);
const METHOD = ['qual o melhor método pra mim?', 'que método eu uso', 'qual método funciona melhor', 'como eu devo estudar?', 'qual é o método ideal'].map((t) => [t, 'method']);
const ESSAY = ['corrige minha redação', 'quero que você corrija a minha redação', 'me dá um tema de redação', 'quero treinar redação', 'qual seria a nota da minha redação?', 'proposta de redação pra hoje', 'tem questões de redação?', 'bora praticar redação'].map((t) => [t, 'essay']);

// Dúvidas e conversa normal: NÃO podem virar comando.
const CHAT = [
  'me explica mitose', 'o que é mitocôndria?', 'qual a diferença entre mitose e meiose', 'como resolver questão de porcentagem', 'por que o céu é azul',
  'oi', 'bom dia pitoquinha', 'obrigada!', 'valeu demais', 'quem descobriu a penicilina?', 'como funciona o sisu?', 'qual a nota de corte de medicina na uft?',
  'to muito ansiosa com a prova', 'me conta uma curiosidade', 'explica de novo mais devagar', 'não entendi a parte do delta', 'pode me dar um exemplo?',
  'como faço uma boa introdução na redação?', 'o que cai mais no enem de biologia', 'quanto tempo devo estudar por dia?', 'me ajuda com essa questão',
  'quais são as competências da redação', 'o que é o enem', 'tô com sono', 'me fala sobre a era vargas', 'tem questão sobre isso no enem?',
].map((t) => [t, 'chat']);

const ALL = [...REMINDERS, ...NOT_REMINDERS, ...CARDS, ...QUIZ, ...EXAM, ...NOT_EXAM, ...PLAN, ...PROGRESS, ...METHOD, ...ESSAY, ...CHAT];

test(`entende o que a estudante quer (${ALL.length} frases variadas)`, () => {
  check(ALL, ([t, kind, extra = {}]) => {
    const r = classify(t);
    if (r.kind !== kind) return `entendeu "${r.kind}", devia ser "${kind}"`;
    for (const [k, v] of Object.entries(extra)) if (k in r && v !== undefined && r[k] !== v && !(typeof v === 'string' && String(r[k]).includes(v))) return `${k} = ${JSON.stringify(r[k])}, esperado ${JSON.stringify(v)}`;
    return null;
  });
});

// ---------------------------------------------------------------- matéria de cada dúvida
const SUBJECT_CASES = [
  ['me explica o que é mitocôndria', 'biologia'], ['como funciona a fotossíntese', 'biologia'], ['qual a diferença entre genótipo e fenótipo', 'biologia'], ['o que é um bioma de cerrado no enem de biologia', 'biologia'],
  ['explica a primeira lei de mendel', 'biologia'], ['como a dengue é transmitida', 'biologia'], ['o que é eutrofização', 'biologia'], ['pra que serve a insulina', 'biologia'], ['o que é seleção natural', 'biologia'],
  ['como calcular a concentração molar de uma solução', 'quimica'], ['o que é pH', 'quimica'], ['como balancear uma reação química', 'quimica'], ['diferença entre éster e éter', 'quimica'],
  ['como funciona uma pilha', 'quimica'], ['o que é isomeria', 'quimica'], ['explica entalpia', 'quimica'], ['o que é meia vida radioativa', 'quimica'], ['como faz estequiometria', 'quimica'],
  ['me explica a segunda lei de newton', 'fisica'], ['como calcular a velocidade média', 'fisica'], ['o que é refração da luz', 'fisica'], ['quanto gasta um chuveiro elétrico', 'fisica'],
  ['como funciona um circuito em série', 'fisica'], ['o que é empuxo', 'fisica'], ['o que é efeito doppler', 'fisica'], ['explica energia cinética', 'fisica'],
  ['como faz regra de três', 'matematica'], ['como calcular porcentagem de desconto', 'matematica'], ['o que é mediana', 'matematica'], ['como resolver equação do segundo grau com bhaskara', 'matematica'],
  ['como calcular a probabilidade de tirar um número par', 'matematica'], ['volume do cilindro', 'matematica'], ['juros compostos', 'matematica'], ['o que é logaritmo', 'matematica'], ['teorema de pitágoras', 'matematica'],
  ['quando usa crase', 'portugues'], ['o que é variação linguística', 'portugues'], ['quais são as funções da linguagem', 'portugues'], ['o que é metáfora', 'portugues'], ['diferença entre coesão e coerência', 'portugues'],
  ['quem foi machado de assis', 'literatura'], ['características do modernismo', 'literatura'], ['resumo de vidas secas', 'literatura'], ['o que foi a semana de arte moderna', 'literatura'],
  ['o que foi a era vargas', 'historia'], ['como foi a abolição da escravidão', 'historia'], ['o que foi a guerra fria', 'historia'], ['explica a ditadura militar no brasil', 'historia'], ['o que foi o iluminismo', 'historia'],
  ['o que é ilha de calor', 'geografia'], ['explica urbanização brasileira', 'geografia'], ['o que é inversão térmica', 'geografia'], ['quais os biomas do brasil', 'geografia'], ['o que é o matopiba', 'geografia'],
  ['o que kant dizia sobre ética', 'filosofia'], ['explica o mito da caverna de platão', 'filosofia'], ['qual a diferença entre hobbes e locke', 'filosofia'],
  ['o que é fato social para durkheim', 'sociologia'], ['o que é indústria cultural', 'sociologia'], ['o que é etnocentrismo', 'sociologia'],
  ['como fazer a proposta de intervenção', 'redacao'], ['como usar repertório sociocultural', 'redacao'],
];
test(`descobre a matéria de cada dúvida (${SUBJECT_CASES.length} perguntas de todas as matérias)`, () => {
  check(SUBJECT_CASES, ([t, want]) => { const got = guessSubject(normalize(t)); return got === want ? null : `matéria "${got}", devia ser "${want}"`; });
});

// ---------------------------------------------------------------- tom (acolher, emergência, estudo)
const MODES = [
  ['to com medo de não passar', 'desabafo'], ['tô muito cansada hoje', 'desabafo'], ['não aguento mais estudar', 'desabafo'], ['acho que sou burra', 'desabafo'], ['to desanimada demais', 'desabafo'],
  ['chorei o dia todo por causa da prova', 'desabafo'], ['me sinto incapaz', 'desabafo'], ['tô sem forças pra continuar', 'desabafo'], ['tô muito estressada com o enem', 'desabafo'], ['vou desistir de medicina', 'desabafo'],
  ['socorro minha amiga desmaiou', 'urgente'], ['to pensando em me matar', 'urgente'], ['não consigo respirar direito', 'urgente'],
  ['me explica estequiometria', 'estudo'], ['como resolve essa questão', 'estudo'], ['o que é mitose', 'estudo'],
  ['oi tudo bem?', 'normal'], ['obrigada pitoquinha', 'normal'],
];
test(`percebe o tom (acolher, emergência, estudo) em ${MODES.length} frases`, () => {
  check(MODES, ([t, want]) => { const got = detectMode(t); return got === want ? null : `tom "${got}", devia ser "${want}"`; });
});

// ---------------------------------------------------------------- rodada 2: jeito de WhatsApp e de microfone
const ROUND2 = [
  ['me lembra de estuda quimica amanha 7 hora', 'reminder'], ['me lembra d revisar bio hj a noite', 'reminder'], ['lembra eu amanha cedo de fazer simulado', 'reminder'],
  ['me da 5 questao de bio', 'quiz', { n: 5, subject: 'biologia' }], ['qro treinar quimica', 'quiz', { subject: 'quimica' }], ['manda 3 qst de mat', 'quiz', { n: 3, subject: 'matematica' }],
  ['faz flash card de quimica', 'cards'], ['cria uns flashcard pra mim de historia', 'cards'], ['bora simulado', 'exam'], ['quero simular o enem', 'exam'],
  ['q q eu estudo hj', 'plan'], ['oq eu estudo hoje', 'plan'], ['oq tem pra hj', 'plan'], ['como to indo', 'progress'], ['como eu tô indo nos estudos?', 'progress'],
  ['qual metodo e melhor pra mim', 'method'], ['corrige minha redaçao pfv', 'essay'],
  ['me explica oq é mitose', 'chat'], ['pq o ceu é azul', 'chat'], ['vc sabe oq é entalpia?', 'chat'], ['nao entendi nd', 'chat'], ['blz, valeu', 'chat'],
].map(([t, k, x]) => [t, k, x]);
test(`rodada 2 — abreviações, erros de digitação e fala transcrita (${ROUND2.length} frases)`, () => {
  check(ROUND2, ([t, kind, extra = {}]) => {
    const r = classify(t);
    if (r.kind !== kind) return `entendeu "${r.kind}", devia ser "${kind}"`;
    for (const [k, v] of Object.entries(extra)) if (r[k] !== v) return `${k} = ${JSON.stringify(r[k])}, esperado ${JSON.stringify(v)}`;
    return null;
  });
});

const SUBJECT2 = [
  ['oq é mitocondria', 'biologia'], ['me explica estequiometria pfv', 'quimica'], ['como faz a conta de regra de 3', 'matematica'], ['n entendi a lei de ohm', 'fisica'],
  ['oq foi a revolucao francesa', 'historia'], ['oq é crase msm', 'portugues'], ['explica dnv a segunda lei de newton', 'fisica'], ['qnd usa porcentagem composta', 'matematica'],
];
test(`rodada 2 — matéria com abreviações (${SUBJECT2.length})`, async () => {
  const { subjectOf, clean } = await import('../server/brain/router.js');
  check(SUBJECT2, ([t, want]) => { const got = subjectOf(clean(t)); return got === want ? null : `matéria "${got}", devia ser "${want}"`; });
});

// ---------------------------------------------------------------- o cérebro inteiro responde (sem IA conectada)
test('cérebro inteiro: cada pedido recebe a resposta certa e nada quebra (sem IA)', async () => {
  const { processInput } = await import('../server/brain/brain.js');
  const INTENT = { reminder: /^task\./, cards: /^study\.cards$/, exam: /^study\.exam$/, quiz: /^study\.quiz$/, plan: /^plan\.today$/, progress: /^study\.progress$/, method: /^study\.method$/, essay: /^essay\./, chat: /^conversation/ };
  const fails = [];
  let i = 0;
  for (const [t, kind] of [...ALL, ...ROUND2]) {
    const r = await processInput(t, { sessionId: `sim-${i++}` });
    if (!INTENT[kind].test(r.intent || '')) fails.push(`"${t}" → intent ${r.intent}, esperado ${kind}`);
    else if (!String(r.text || '').trim()) fails.push(`"${t}" → resposta vazia`);
    else if (kind === 'chat' && r.intent !== 'conversation.noai' && !/192|188/.test(r.text)) fails.push(`"${t}" → sem IA deveria explicar como ligar (${r.intent})`);
  }
  assert.equal(fails.length, 0, `\n${fails.join('\n')}`);
});
