// ENTENDER O PEDIDO — decide o que a estudante quer, do jeito que ela falar (com gíria, sem
// acento, com erro de digitação, ditado no microfone): lembrete, flashcards, questões, simulado,
// plano do dia, progresso, melhor método, redação… ou conversa com a tutora.
// É uma função pura (não grava nada): testada com centenas de frases em tests/student-sim.test.js.
import { normalize } from '../core/text.js';
import { SUBJECTS, guessSubject, AREAS } from '../study/catalog.js';

/** Abreviações de WhatsApp e erros comuns de fala/digitação → palavra inteira. */
const ABBREV = [
  [/\bhj\b/g, 'hoje'], [/\bamnh\b/g, 'amanha'], [/\boq\b/g, 'o que'], [/\bq q\b/g, 'o que'], [/\bpq\b/g, 'por que'], [/\bvc\b/g, 'voce'], [/\bvcs\b/g, 'voces'],
  [/\btb(m)?\b/g, 'tambem'], [/\btd\b/g, 'tudo'], [/\bmsm\b/g, 'mesmo'], [/\bqnd\b/g, 'quando'], [/\bqnt(o)?\b/g, 'quanto'], [/\bmt(o)?\b/g, 'muito'],
  [/\bnd\b/g, 'nada'], [/\bn\b(?= (entendi|sei|consigo|aguento|lembro|quero))/g, 'nao'], [/\bdnv\b/g, 'de novo'], [/\bqro\b/g, 'quero'], [/\bqr\b/g, 'quer'],
  [/\bqsts?\b/g, 'questoes'], [/\bquestao\b/g, 'questao'], [/\bexs?\b/g, 'exercicios'], [/\bd\b(?= [a-z])/g, 'de'], [/\bpra mim\b/g, 'pra mim'],
  [/\bblz\b/g, 'beleza'], [/\bvlw\b/g, 'valeu'], [/\bobg\b/g, 'obrigado'], [/\bpfv\b/g, 'por favor'], [/\bregra de 3\b/g, 'regra de tres'],
  [/\bestuda\b/g, 'estudar'], [/\bsimular o enem\b/g, 'fazer um simulado'], [/\bsimular\b/g, 'simulado'],
  [/\bq\b(?= (eu|tem|voce|e|eh))/g, 'que'], [/^q /, 'o que '],
];
export function expand(n) { let s = ` ${n} `; for (const [re, to] of ABBREV) s = s.replace(re, to); return s.replace(/\s+/g, ' ').trim(); }

/** Tira o nome da IA, cumprimentos e cortesias do começo ("oi pitoquinha, por favor, ..."). */
export function clean(text) {
  let n = expand(normalize(text));
  for (let i = 0; i < 4; i++) {
    const before = n;
    n = n
      .replace(/^(ei|oi|ola|opa|e ai|eae|eai|bom dia|boa tarde|boa noite|hey)[,!. ]+/, '')
      .replace(/^(pitoquinha|pitoca|pito)[,!. ]+/, '')
      .replace(/^(por favor|pfv|pf|pls)[,!. ]+/, '')
      .replace(/^(voce|vc|tu) (pode|poderia|consegue|conseguiria) /, '')
      .replace(/^(tem como|da pra|dá pra|daria pra|sera que (voce|vc) pode) /, '')
      .replace(/^(sera que da pra) /, '')
      .trim();
    if (n === before) break;
  }
  return n.replace(/[,.!?]+$/, '').replace(/\s+por favor$/, '').trim();
}

const NUM_WORDS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20 };
const numberIn = (s) => { const m = String(s).match(/\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte)\b/); return m ? (Number(m[1]) || NUM_WORDS[m[1]] || null) : null; };

/** Matéria pelo nome escrito ("bio", "quimica organica", "mat"…) ou pelas palavras do assunto. */
const SUBJECT_ALIASES = [
  [/\b(bio|biologia)\b/, 'biologia'], [/\b(quimica|qui)\b/, 'quimica'], [/\b(fisica|fis)\b/, 'fisica'],
  [/\b(matematica|mat|matematic\w*)\b/, 'matematica'], [/\b(portugues|gramatica|interpretacao de texto)\b/, 'portugues'],
  [/\b(literatura|lit)\b/, 'literatura'], [/\b(ingles|english)\b/, 'ingles'], [/\b(espanhol)\b/, 'espanhol'],
  [/\b(historia|hist)\b/, 'historia'], [/\b(geografia|geo)\b/, 'geografia'], [/\b(filosofia|filo)\b/, 'filosofia'],
  [/\b(sociologia|socio)\b/, 'sociologia'], [/\b(redacao)\b/, 'redacao'], [/\b(artes?)\b/, 'artes'],
];
export function subjectOf(n) {
  for (const [re, id] of SUBJECT_ALIASES) if (re.test(n)) return id;
  return guessSubject(n);
}
const AREA_ALIASES = [[/\bnatureza\b/, 'natureza'], [/\bhumanas\b/, 'humanas'], [/\blinguagens\b/, 'linguagens'], [/\bmatematica\b/, 'matematica']];

/** Assunto (o que sobrar depois de "de/sobre") — tirando o nome da matéria se for só isso. */
function topicFrom(rest) {
  const t = String(rest || '').replace(/^(de|sobre|do|da|dos|das|em|no|na|pra|para|com)\s+/, '').replace(/\b(por favor|pra mim|pfv|ai|agora)\b/g, '').replace(/\s+/g, ' ').trim();
  if (!t || /^(isso|disso|essa|esse|esse assunto|essa materia|o que (voce|vc) explicou|a explicacao)$/.test(t)) return { topic: null, fromLast: !!t || false };
  return { topic: t, fromLast: false };
}

/**
 * Classifica a frase. Devolve { kind, ... } ou { kind: 'chat' }.
 * kinds: reminder | cards | exam | quiz | plan | progress | method | essay | chat
 */
export function classify(text) {
  const raw = String(text || '');
  const n = clean(raw);

  // ---- lembrete (nunca confundir com "me ajuda a lembrar a tabela periódica")
  const rm = n.match(/^(?:me |eu quero que (?:voce|vc) me |quero que (?:voce|vc) me )?(?:lembr(?:a|e|ar)|avis(?:a|e|ar)|notific(?:a|ar))(?: me| eu|-me)?\s+(.+)$/) || n.match(/^(?:lembra|lembre) (?:eu|de mim)\s+(.+)$/)
    || n.match(/^(?:coloca|coloque|cria|crie|bota|poe|faz|faca|agenda|agende|marca|marque)\s+(?:um |uma )?(?:lembrete|alarme|aviso)\s*(?:pra mim\s*)?(?:de |pra |para |que )?(.*)$/);
  if (rm && !/^(o que|como|qual|quais|quando foi|quem)\b/.test(rm[1] || '')) return { kind: 'reminder', what: rm[1] || '' };

  // ---- flashcards
  const fc = n.match(/(?:^|\b)(?:cria|crie|criar|faz|faca|fazer|gera|gere|gerar|monta|monte|montar|transforma|transforme|transformar|quero|me da|me de|manda|bora|vamos)\b[^?]*?\b(?:flash ?cards?|flashcard|cartoes|cartao|cards)\b\s*(.*)$/)
    || n.match(/^(?:flash ?cards?|cartoes)\s*(.*)$/);
  if (fc) {
    const { topic, fromLast } = topicFrom(fc[1]);
    return { kind: 'cards', topic, fromLast: fromLast || !topic, n: numberIn(n.slice(0, n.search(/flash|cart|cards/))) || null, subject: topic ? subjectOf(topic) : null };
  }

  // ---- simulado (área toda / dia de prova)
  if (/\bsimulado\b/.test(n) && !/\b(o que e|como funciona|como e)\b/.test(n)) {
    const area = AREA_ALIASES.find(([re]) => re.test(n))?.[1] || null;
    const type = /\b(1|primeiro) dia\b/.test(n) ? 'dia1' : /\b(2|segundo) dia\b/.test(n) ? 'dia2' : /\b(mini|rapido|pequeno|curto)\b/.test(n) ? 'mini' : area;
    return { kind: 'exam', type };
  }

  // ---- redação
  if (/\b(corrig\w+|corrija|avali\w+|nota)\b.*\bredacao\b|\bredacao\b.*\b(corrig\w+|nota)\b|\b(tema|proposta) de redacao\b|\b(quero|vamos|bora|preciso) (escrever|treinar|fazer|praticar) (uma )?redacao\b|\b(questoes|questao|exercicios) de redacao\b/.test(n)) {
    return { kind: 'essay', withText: raw.length > 600, theme: /\b(tema|proposta)\b/.test(n) };
  }

  // ---- questões / exercícios / "me testa"
  const qm = n.match(/\b(?:me da|me de|me passa|me manda|quero|queria|manda|gera|gere|cria|crie|faz|faca|bora|vamos|preciso de|preciso|posso)\s+(?:fazer |treinar |resolver |praticar |umas |uns |algumas |alguns |mais )*(?:(\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+)?(?:questoes|questao|exercicios|exercicio|questoes estilo enem|perguntas de prova|perguntas estilo enem)\b\s*(.*)$/)
    || n.match(/\b(?:quero|vamos|bora|preciso)\s+(?:treinar|praticar|exercitar)\s+(.+)$/)
    || n.match(/\bme (?:testa|teste|avalia|avalie)(?:\s+(?:em |sobre |de |com )?(.*))?$/);
  if (qm) {
    const restRaw = String((qm.length > 2 ? qm[2] : qm[1]) || '');
    const difficulty = /\b(dificil|dificeis|pesad\w*|cabulos\w*)\b/.test(n) ? 'dificil' : /\b(facil|faceis|tranquil\w*|basic\w*)\b/.test(n) ? 'facil' : null;
    const { topic } = topicFrom(restRaw.replace(/^(bem |mais )?(dificil|dificeis|facil|faceis|media|medias|basica|basicas)\s+/, ''));
    const subj = topic ? subjectOf(topic) : null;
    const nameOnly = subj && SUBJECTS[subj] && normalize(SUBJECTS[subj].name) === topic;
    const area = AREA_ALIASES.find(([re]) => re.test(topic || ''))?.[1] || null;
    return { kind: 'quiz', difficulty, n: Math.min(10, numberIn(n) || 5), subject: area && !subj ? null : subj, area: subj ? null : area, topic: nameOnly || (subj && SUBJECT_ALIASES.some(([re]) => re.test(topic) && topic.split(' ').length <= 2)) ? null : topic };
  }

  // ---- plano do dia / semana
  if (/\b((o )?que (eu )?(estudo|vou estudar|devo estudar|tenho que estudar|estudar)( hoje| agora)?|meu plano|plano (de hoje|de estudos?|da semana|do dia)|minha missao|missao (de hoje|do dia)|o que tem (pra|para) (hoje|estudar)|meu cronograma|cronograma (de hoje|da semana)|o que falta (hoje|estudar)|qual (e )?(o )?meu proximo bloco)\b/.test(n)) {
    return { kind: 'plan', week: /\bsemana\b/.test(n) };
  }

  // ---- progresso
  if (/\b(como (eu )?(to|tou|estou) (indo|me saindo)|meu (progresso|desempenho|rendimento)|minhas estatisticas|quantos dias seguidos|minha sequencia|quantas questoes (eu )?(fiz|acertei|ja fiz)|onde (eu )?(to|estou) (mais )?(fraca|fraco|pior)|em que (eu )?(to|estou) (mais )?(fraca|fraco|pior)|meus pontos fracos|o que (eu )?preciso melhorar)\b/.test(n)) {
    return { kind: 'progress' };
  }

  // ---- melhor método
  if (/\b(qual|que)\s+(e\s+)?(o\s+)?(melhor\s+)?metodo\b|\bmetodo (ideal|que mais funciona|certo pra mim)\b|\bcomo (eu )?(devo|tenho que) estudar\b/.test(n)) {
    return { kind: 'method' };
  }

  return { kind: 'chat' };
}

export { AREAS };
