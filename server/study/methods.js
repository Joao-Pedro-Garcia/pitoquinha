// OS 10 MÉTODOS DE ESTUDO que a Pitoquinha testa com a estudante.
// Cada um tem: como funciona, passo a passo, duração sugerida e como a Pitoquinha deve se
// comportar durante a sessão (instrução para a IA). O motor adaptativo (learner.js) mede
// qual funciona melhor para ELA (nota que ela dá + acertos no teste rápido do fim).

export const METHODS = {
  pomodoro: {
    name: 'Pomodoro', emoji: '🍅', minutes: 50,
    short: 'Blocos de 25 minutos de foco total com 5 de pausa.',
    why: 'Combate a procrastinação e o cansaço: o cérebro rende mais em blocos curtos com pausa.',
    steps: ['Escolha UM assunto e deixe o celular só com a Pitoquinha aberta.', 'Estude 25 minutos sem parar (teoria + exemplos).', 'Pausa de 5 minutos: levante, beba água.', 'Mais 25 minutos, agora fazendo exercícios.', 'No fim, diga em voz alta o que aprendeu.'],
    tutor: 'Método POMODORO: respostas curtas e diretas para não quebrar o foco. Se ela puxar outro assunto, lembre com carinho que é hora de foco e anote para a pausa.',
  },
  recall: {
    name: 'Recordação ativa', emoji: '🧠', minutes: 40,
    short: 'Fechar o material e tentar lembrar tudo antes de reler.',
    why: 'Puxar a informação da memória fixa muito mais do que reler (é um dos métodos com mais evidência científica).',
    steps: ['Leia/assista a teoria uma vez, com atenção (15 min).', 'Feche tudo e escreva ou fale tudo que lembra.', 'A Pitoquinha faz perguntas sobre o assunto.', 'Abra o material e confira o que faltou.', 'Repita só a parte que esqueceu.'],
    tutor: 'Método RECORDAÇÃO ATIVA: NÃO entregue a explicação pronta. Faça perguntas de memória, uma por vez, e espere ela responder; depois corrija e complete o que faltou.',
  },
  spaced: {
    name: 'Repetição espaçada', emoji: '🃏', minutes: 30,
    short: 'Flashcards revisados em intervalos cada vez maiores.',
    why: 'Revisar no momento em que você está quase esquecendo grava na memória de longo prazo.',
    steps: ['Revise os cartões que vencem hoje (aba Revisão).', 'Seja honesta: marque "Errei" se não lembrou.', 'Crie cartões novos do assunto do dia (a Pitoquinha ajuda).', 'Volte amanhã: os intervalos se ajustam sozinhos.'],
    tutor: 'Método REPETIÇÃO ESPAÇADA: ajude a transformar o conteúdo em cartões curtos (pergunta → resposta) e a revisar. Ofereça criar flashcards do que for explicado.',
  },
  feynman: {
    name: 'Técnica Feynman', emoji: '👩‍🏫', minutes: 40,
    short: 'Explicar o assunto com palavras simples, como se ensinasse alguém.',
    why: 'Se você não consegue explicar de forma simples, ainda não entendeu: o método mostra exatamente onde está a dúvida.',
    steps: ['Escolha o conceito.', 'Explique para a Pitoquinha (falando ou escrevendo) como se ela tivesse 12 anos.', 'A Pitoquinha aponta as lacunas e os erros.', 'Volte ao material só nessas lacunas.', 'Explique de novo, mais simples ainda.'],
    tutor: 'Método FEYNMAN: peça que ELA explique o conceito com palavras simples. Faça papel de aluna curiosa de 12 anos: pergunte "por quê?", aponte com gentileza as lacunas e os erros, e só então complete.',
  },
  questions: {
    name: 'Resolução de questões', emoji: '✅', minutes: 50,
    short: 'Aprender resolvendo questões no estilo ENEM e estudando os erros.',
    why: 'O ENEM é prova de questões: treinar o formato e o tempo é o que mais aumenta a nota.',
    steps: ['Faça um bloco de questões do assunto (aba Questões).', 'Marque a resposta antes de ver a explicação.', 'Leia a explicação de TODAS, inclusive as que acertou no chute.', 'Os erros vão para o Caderno de Erros.', 'Refaça os erros daqui a alguns dias.'],
    tutor: 'Método RESOLUÇÃO DE QUESTÕES: trabalhe a partir de questões no estilo ENEM. Ao explicar, mostre o raciocínio, por que cada alternativa errada é errada e qual pegadinha a prova usou.',
  },
  interleaving: {
    name: 'Prática intercalada', emoji: '🔀', minutes: 45,
    short: 'Misturar assuntos e matérias na mesma sessão.',
    why: 'Alternar obriga o cérebro a escolher a estratégia certa para cada problema — como acontece na prova.',
    steps: ['Escolha 3 assuntos diferentes (ex.: genética, estequiometria e porcentagem).', 'Alterne: um exercício de cada, em rodízio.', 'Antes de resolver, diga qual assunto/fórmula a questão pede.', 'No fim, compare em qual assunto errou mais.'],
    tutor: 'Método PRÁTICA INTERCALADA: misture assuntos. Ao propor exercícios, alterne temas e peça que ela identifique primeiro qual conteúdo e qual estratégia a questão exige.',
  },
  mindmap: {
    name: 'Mapas mentais', emoji: '🗺️', minutes: 40,
    short: 'Organizar o assunto em um desenho com ligações e palavras-chave.',
    why: 'Ver as ligações entre os conceitos ajuda quem aprende melhor visualmente e facilita a revisão.',
    steps: ['Escreva o tema no centro da folha.', 'Puxe ramos com os subtemas (a Pitoquinha sugere a estrutura).', 'Use palavras-chave, cores e desenhos, não frases longas.', 'Tire foto do mapa e mande para a Pitoquinha revisar.', 'Revise olhando só o mapa.'],
    tutor: 'Método MAPAS MENTAIS: organize o conteúdo em estrutura hierárquica curta (tema → ramos → palavras-chave), com ligações entre ideias. Se ela mandar a foto do mapa, avalie o que falta e o que está errado.',
  },
  cornell: {
    name: 'Método Cornell', emoji: '🗒️', minutes: 45,
    short: 'Anotações divididas em: perguntas, notas e resumo.',
    why: 'Transforma a aula/leitura em perguntas de revisão e obriga a resumir — duas coisas que fixam o conteúdo.',
    steps: ['Divida a folha: coluna estreita à esquerda, área de notas à direita, faixa de resumo embaixo.', 'Durante o estudo, anote à direita.', 'Depois, escreva perguntas na coluna da esquerda.', 'Escreva um resumo de 3 a 5 linhas embaixo.', 'Mande foto para a Pitoquinha conferir e criar flashcards.'],
    tutor: 'Método CORNELL: ajude a transformar o conteúdo em notas objetivas, perguntas-chave para a coluna da esquerda e um resumo final de 3 a 5 linhas.',
  },
  socratic: {
    name: 'Perguntas socráticas', emoji: '💬', minutes: 35,
    short: 'A Pitoquinha guia com perguntas até você chegar à resposta sozinha.',
    why: 'Descobrir a resposta por conta própria gera entendimento profundo e confiança.',
    steps: ['Traga a dúvida ou a questão.', 'Responda às perguntas da Pitoquinha, uma por vez.', 'Não tenha medo de errar: o erro guia a próxima pergunta.', 'No fim, resuma com suas palavras o que descobriu.'],
    tutor: 'Método SOCRÁTICO: NUNCA dê a resposta direto. Faça UMA pergunta curta por vez que leve ao próximo passo do raciocínio, elogie o acerto e, no erro, dê uma pista. Só revele a resposta se ela pedir explicitamente depois de tentar.',
  },
  simulado: {
    name: 'Simulado cronometrado', emoji: '⏱️', minutes: 60,
    short: 'Questões no tempo real de prova (3 minutos por questão).',
    why: 'Treina o ritmo, o cansaço e a ansiedade do dia da prova; mostra o nível real.',
    steps: ['Escolha a área e o número de questões (aba Questões → Simulado).', 'Faça sem consultar nada, no tempo.', 'Só depois veja as explicações.', 'Anote quanto tempo sobrou ou faltou.', 'Estude os assuntos que mais errou.'],
    tutor: 'Método SIMULADO: durante a prova não dê dicas. Depois, analise o desempenho: assuntos mais errados, gestão do tempo e plano de revisão.',
  },
};

export const methodIds = () => Object.keys(METHODS);
export const validMethod = (id) => Object.prototype.hasOwnProperty.call(METHODS, id);
export const methodName = (id) => METHODS[id]?.name || id;

/** Lista pública (para a tela), sem as instruções internas da IA. */
export function publicMethods() {
  return Object.entries(METHODS).map(([id, m]) => ({ id, name: m.name, emoji: m.emoji, minutes: m.minutes, short: m.short, why: m.why, steps: m.steps }));
}

/**
 * Questionário "Como você aprende melhor?" — cada resposta dá pontos iniciais a alguns
 * métodos. É só o ponto de partida: quem decide de verdade são os resultados das sessões.
 */
export const STYLE_QUIZ = [
  { q: 'Quando você estuda sozinha, o que mais atrapalha?', options: [
    { t: 'Me distraio com o celular e perco o foco', m: { pomodoro: 2, simulado: 0.5 } },
    { t: 'Leio e depois parece que não ficou nada', m: { recall: 2, spaced: 1 } },
    { t: 'Entendo na hora, mas esqueço dias depois', m: { spaced: 2, recall: 1 } },
    { t: 'Não sei por onde começar', m: { cornell: 1, mindmap: 1.5 } },
  ] },
  { q: 'Como você entende melhor um assunto novo?', options: [
    { t: 'Vendo esquemas, desenhos e cores', m: { mindmap: 2, cornell: 0.5 } },
    { t: 'Fazendo exercícios logo de cara', m: { questions: 2, interleaving: 1 } },
    { t: 'Explicando para alguém', m: { feynman: 2, socratic: 0.5 } },
    { t: 'Conversando e respondendo perguntas', m: { socratic: 2, recall: 0.5 } },
  ] },
  { q: 'Na hora da prova, o que mais te preocupa?', options: [
    { t: 'O tempo não dar', m: { simulado: 2, questions: 0.5 } },
    { t: 'Confundir qual fórmula/assunto usar', m: { interleaving: 2, questions: 0.5 } },
    { t: 'Dar branco no que estudei', m: { recall: 1.5, spaced: 1 } },
    { t: 'Ficar ansiosa', m: { simulado: 1.5, pomodoro: 0.5 } },
  ] },
  { q: 'Que tipo de anotação combina com você?', options: [
    { t: 'Resumos organizados', m: { cornell: 2 } },
    { t: 'Mapas e setas', m: { mindmap: 2 } },
    { t: 'Cartões de pergunta e resposta', m: { spaced: 2 } },
    { t: 'Quase não anoto, prefiro praticar', m: { questions: 1.5, interleaving: 0.5 } },
  ] },
  { q: 'Quanto tempo você aguenta estudar sem pausa?', options: [
    { t: 'Uns 20–30 minutos', m: { pomodoro: 2, spaced: 0.5 } },
    { t: 'Uns 45 minutos', m: { cornell: 0.5, feynman: 0.5, questions: 0.5 } },
    { t: 'Mais de 1 hora tranquilo', m: { simulado: 1.5, interleaving: 0.5 } },
  ] },
  { q: 'Quando erra uma questão, você…', options: [
    { t: 'Quero entender o porquê na hora', m: { socratic: 1, feynman: 1 } },
    { t: 'Prefiro ver a resolução completa', m: { questions: 1.5 } },
    { t: 'Anoto para revisar depois', m: { spaced: 1, cornell: 1 } },
  ] },
  { q: 'O que te motiva mais?', options: [
    { t: 'Ver minha nota subindo', m: { simulado: 1, questions: 1 } },
    { t: 'Sentir que entendi de verdade', m: { feynman: 1.5, socratic: 1 } },
    { t: 'Cumprir as metas do dia', m: { pomodoro: 1.5, spaced: 0.5 } },
  ] },
  { q: 'Você prefere estudar…', options: [
    { t: 'Um assunto por vez, até o fim', m: { cornell: 1, recall: 0.5 } },
    { t: 'Misturando matérias', m: { interleaving: 2 } },
    { t: 'Do jeito que a Pitoquinha sugerir', m: {} },
  ] },
];

/** Converte as respostas do questionário (índice da opção escolhida em cada pergunta) em pontos por método (0..1). */
export function priorsFromQuiz(answers = []) {
  const pts = Object.fromEntries(methodIds().map((id) => [id, 0]));
  STYLE_QUIZ.forEach((item, i) => {
    const opt = item.options[Number(answers[i])];
    if (!opt) return;
    for (const [m, v] of Object.entries(opt.m)) if (m in pts) pts[m] += v;
  });
  const max = Math.max(1, ...Object.values(pts));
  return Object.fromEntries(Object.entries(pts).map(([k, v]) => [k, Math.round((v / max) * 100) / 100]));
}
