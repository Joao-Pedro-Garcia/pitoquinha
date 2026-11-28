// CATEGORIAS DAS CONVERSAS (por matéria do ENEM, redação, plano, conversa…).
// Usadas para classificar as mensagens das conversas (server/core/chats.js).

export const CATEGORIES = {
  biologia: 'Biologia',
  quimica: 'Química',
  fisica: 'Física',
  matematica: 'Matemática',
  linguagens: 'Linguagens',
  humanas: 'Humanas',
  redacao: 'Redação',
  plano: 'Plano e métodos',
  tarefas: 'Lembretes',
  memoria: 'Memória',
  desabafo: 'Desabafo',
  conversa: 'Conversa',
  sistema: 'Sistema',
};

const SUBJECT_TO_CAT = {
  biologia: 'biologia', quimica: 'quimica', fisica: 'fisica', matematica: 'matematica',
  portugues: 'linguagens', literatura: 'linguagens', ingles: 'linguagens', espanhol: 'linguagens', artes: 'linguagens',
  historia: 'humanas', geografia: 'humanas', filosofia: 'humanas', sociologia: 'humanas',
  redacao: 'redacao',
};

/** Escolhe a categoria de uma resposta do cérebro. */
export function categoryOf(result = {}) {
  const i = String(result.intent || '');
  if (result.subject && SUBJECT_TO_CAT[result.subject]) return SUBJECT_TO_CAT[result.subject];
  if (result.tone === 'desabafo' && i.startsWith('conversation')) return 'desabafo';
  if (i.startsWith('essay')) return 'redacao';
  if (i.startsWith('study.') || i.startsWith('plan.')) return 'plano';
  if (i.startsWith('task.')) return 'tarefas';
  if (i.startsWith('memory.')) return 'memoria';
  if (i.startsWith('conversation')) return 'conversa';
  return 'sistema';
}

/** Frases com dado sensível: nunca são gravadas nas conversas. */
export const SENSITIVE_IN = /\b(senha|cpf|cartao|cartão|cvv|token|pin)\b|\b(?:\d[ .-]?){11,16}\b/i;
