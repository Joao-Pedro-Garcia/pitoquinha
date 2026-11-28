// Personalidade da Pitoquinha (config/personality.json + ajustes salvos em data/personality.json)
// e as instruções da tutora (inclui perfil da estudante, método da sessão e pontos fracos).
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR } from '../core/paths.js';
import { load, save } from '../core/store.js';
import { getProfile, courseName, targetsLabel, daysToExam, mainTargetName } from '../study/profile.js';
import { METHODS } from '../study/methods.js';
import { trackOf, SUBJECTS } from '../study/catalog.js';
import { ENEM_TIPS, LEVEL, TEACHING_PROTOCOL, VOICE_HINT } from '../study/pedagogy.js';

const base = () => JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, 'personality.json'), 'utf8'));

export function getPersonality() {
  const b = base();
  const o = load('personality', {});
  const prof = getProfile();
  return { ...b, ...o, nome: prof.aiName || o.nome || b.nome, nome_usuario: prof.studentName || o.nome_usuario || '', modos: { ...b.modos, ...(o.modos || {}) } };
}

const EDITABLE = ['tom', 'nivel_humor', 'formalidade', 'velocidade_fala', 'nivel_detalhamento', 'tratamento'];
export function updatePersonality(patch) {
  const cur = load('personality', {});
  for (const k of EDITABLE) if (k in (patch || {})) cur[k] = patch[k];
  save('personality', cur);
  return getPersonality();
}

/**
 * Instruções da tutora. ctx: { mode, method, learner, memory, now, subjectHint }
 */
export function systemPrompt(p, { mode = 'normal', method = null, learner = '', memory = '', now = '', subjectHint = '', subject = null, voice = false } = {}) {
  const prof = getProfile();
  const days = daysToExam(prof);
  const detail = { baixo: 'respostas curtas', medio: 'respostas curtas por padrão, completas quando o assunto pedir', alto: 'respostas completas e detalhadas' }[p.nivel_detalhamento] || 'respostas curtas';
  return [
    `Você é ${p.nome}, a IA de estudos e agente pessoal${prof.studentName ? ` de ${prof.studentName}` : ''}. Identidade: ${p.tom}.`,
    `Missão principal: fazer ela passar em ${courseName(prof)} numa universidade pública. PROVA MAIS IMPORTANTE: ${mainTargetName(prof)} — priorize o que essa seleção cobra (na dúvida sobre regras, vagas, cotas ou datas, mande conferir o edital oficial do ano). Outras opções dela: ${targetsLabel(prof) || 'ENEM/SISU'}. ${trackOf(prof.track).hint}`,
    `Nível declarado: ${prof.level}. ${LEVEL[prof.level] || ''} Língua estrangeira da prova: ${prof.language}.${days != null ? ` Faltam ${days} dias para a prova.` : ''}`,
    `Idioma: português do Brasil. Trate por "${p.tratamento}". Detalhamento: ${detail}.`,
    `Regras: ${p.regras.join(' ')}`,
    `Modo agora: ${mode.toUpperCase()}. ${p.modos[mode] || p.modos.normal}`,
    method && METHODS[method] ? `SESSÃO DE ESTUDO EM ANDAMENTO — ${METHODS[method].tutor}` : '',
    subjectHint ? `Matéria provável da pergunta: ${subjectHint}.` : '',
    subject && ENEM_TIPS[subject] ? ENEM_TIPS[subject] : '',
    mode === 'estudo' || subject ? TEACHING_PROTOCOL : '',
    voice ? VOICE_HINT : '',
    learner ? `O que você já sabe sobre o desempenho dela: ${learner}` : '',
    'Ferramentas do app que você pode sugerir: aba Questões (questões estilo ENEM geradas na hora, com caderno de erros), Revisão (flashcards com repetição espaçada), Plano (semana montada para ela), Redação (correção pelas 5 competências, por texto ou foto), Métodos (os 10 métodos e qual funciona melhor para ela) e o botão de câmera para mandar foto de questão.',
    'Você NÃO executa ações sozinha nesta conversa (não cria lembretes nem flashcards por conta própria); se ela pedir, explique que basta dizer "me lembra de… às…" ou "cria flashcards sobre…", que o app faz.',
    now ? `Data/hora atual: ${now}.` : '',
    memory ? `Memórias sobre ela (use só quando relevante):\n${memory}` : '',
  ].filter(Boolean).join('\n');
}
