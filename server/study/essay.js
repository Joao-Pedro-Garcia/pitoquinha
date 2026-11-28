// REDAÇÃO DO ENEM — correção pelas 5 competências (0 a 200 cada, de 40 em 40), por texto
// digitado ou FOTO da folha escrita à mão. Guarda o histórico para mostrar a evolução.
// Também cria propostas de tema inéditas (com textos motivadores curtos) para treinar.
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { askJSON, parseJSON } from './ai.js';
import { see } from '../brain/vision.js';
import { getProfile } from './profile.js';

const FILE = 'essays';
const db = () => load(FILE, { items: [] });
const commit = (d) => save(FILE, d);

export const COMPETENCIES = [
  { n: 1, name: 'Norma culta', desc: 'Domínio da modalidade escrita formal da língua portuguesa.' },
  { n: 2, name: 'Tema e repertório', desc: 'Compreender a proposta e usar conhecimentos de várias áreas, dentro do tipo dissertativo-argumentativo.' },
  { n: 3, name: 'Argumentação', desc: 'Selecionar, organizar e interpretar informações e argumentos em defesa de um ponto de vista.' },
  { n: 4, name: 'Coesão', desc: 'Uso dos mecanismos linguísticos para construir a argumentação (conectivos, retomadas).' },
  { n: 5, name: 'Proposta de intervenção', desc: 'Proposta para o problema, com agente, ação, modo/meio, finalidade e detalhamento, respeitando os direitos humanos.' },
];
const STEP = [0, 40, 80, 120, 160, 200];
const snap = (v) => STEP.reduce((best, s) => (Math.abs(s - Number(v || 0)) < Math.abs(best - Number(v || 0)) ? s : best), 0);

const SYSTEM = [
  'Você é corretora experiente de redações do ENEM e corrige com o rigor da banca, mas com explicações gentis e práticas para a estudante melhorar.',
  'Avalie as 5 competências do ENEM. Cada nota é 0, 40, 80, 120, 160 ou 200. Seja justa: não dê 200 se houver desvios; não seja cruel sem motivo.',
  'Se o texto fugir totalmente do tema, não for dissertativo-argumentativo ou tiver menos de 7 linhas, explique que seria nota zero na prova.',
  'Na competência 5, verifique os 5 elementos da proposta: agente, ação, modo/meio, finalidade e detalhamento.',
  'Em cada comentário, cite um trecho curto da própria redação e diga como reescrever.',
  'Formato: {"tema_identificado":"...","competencias":[{"nota":0,"comentario":"..."},{...},{...},{...},{...}],"pontos_fortes":["..."],"melhorias":["..."],"intervencao":{"agente":true,"acao":true,"modo":false,"finalidade":true,"detalhamento":false},"reescrita_sugerida":"um parágrafo reescrito como exemplo","resumo":"2 frases"}',
].join(' ');

/** Normaliza a correção que veio da IA. */
export function normalizeCorrection(data) {
  const comps = (Array.isArray(data?.competencias) ? data.competencias : []).slice(0, 5);
  if (comps.length !== 5) throw Object.assign(new Error('a correção veio incompleta (tente de novo)'), { status: 502 });
  const competencias = comps.map((c, i) => ({ n: i + 1, name: COMPETENCIES[i].name, nota: snap(c?.nota), comentario: String(c?.comentario || '').slice(0, 1500) }));
  const iv = data?.intervencao || {};
  return {
    tema: String(data?.tema_identificado || '').slice(0, 200),
    competencias,
    total: competencias.reduce((s, c) => s + c.nota, 0),
    pontosFortes: (Array.isArray(data?.pontos_fortes) ? data.pontos_fortes : []).map((x) => String(x).slice(0, 300)).slice(0, 5),
    melhorias: (Array.isArray(data?.melhorias) ? data.melhorias : []).map((x) => String(x).slice(0, 300)).slice(0, 6),
    intervencao: Object.fromEntries(['agente', 'acao', 'modo', 'finalidade', 'detalhamento'].map((k) => [k, !!iv[k]])),
    reescrita: String(data?.reescrita_sugerida || '').slice(0, 1500),
    resumo: String(data?.resumo || '').slice(0, 500),
  };
}

/**
 * Corrige uma redação. { text } (digitada) ou { images } (foto da folha; até 3 páginas).
 * theme: tema proposto (opcional, ajuda a avaliar a competência 2).
 */
export async function correct({ text = '', images = [], theme = '' } = {}) {
  const t = String(text || '').trim();
  const th = String(theme || '').trim().slice(0, 200);
  if (!t && !images.length) throw Object.assign(new Error('Escreva a redação ou mande a foto da folha.'), { status: 400 });
  if (t && t.length < 300 && !images.length) throw Object.assign(new Error('A redação está muito curta para corrigir (o ENEM exige no mínimo 7 linhas).'), { status: 400 });
  let result; let transcript = '';
  if (images.length) {
    const out = await see({
      system: `${SYSTEM} Antes, TRANSCREVA a redação da foto (letra de mão) no campo "transcricao"; se algum trecho estiver ilegível, marque [ilegível] e não invente.`,
      text: `${th ? `Tema proposto: ${th}\n` : ''}Corrija a redação da(s) foto(s). Inclua o campo "transcricao".`,
      images: images.slice(0, 3),
      maxTokens: 4000,
      timeoutMs: 90000,
    });
    const data = parseJSON(out.text);
    transcript = String(data.transcricao || '').slice(0, 6000);
    result = normalizeCorrection(data);
  } else {
    const { data } = await askJSON({ system: SYSTEM, user: `${th ? `Tema proposto: ${th}\n\n` : ''}Redação:\n"""${t.slice(0, 6000)}"""`, maxTokens: 3500, strong: true, timeoutMs: 90000 });
    result = normalizeCorrection(data);
  }
  const item = { id: crypto.randomUUID(), at: new Date().toISOString(), theme: th || result.tema, text: t || transcript, byPhoto: !!images.length, ...result };
  const d = db();
  d.items.push(item);
  if (d.items.length > 200) d.items.splice(0, d.items.length - 200);
  commit(d);
  return item;
}

export function history() {
  return db().items.map(({ text, ...rest }) => ({ ...rest, preview: String(text || '').slice(0, 140) })).reverse();
}
export const get = (id) => db().items.find((x) => x.id === id) || null;

/** Proposta de tema inédita no estilo ENEM (com textos motivadores curtos, sem inventar dados). */
export async function newTheme() {
  const p = getProfile();
  const { data } = await askJSON({
    system: 'Você cria propostas de redação INÉDITAS no estilo do ENEM (problema social brasileiro, tema em forma de frase nominal). Não diga que é de uma prova real. Textos motivadores curtos e genéricos: NÃO invente números, estatísticas, leis ou citações de pessoas reais.',
    user: `Crie uma proposta de redação${p.track === 'medicina' ? ' (pode envolver saúde, ciência ou sociedade, mas não obrigatoriamente)' : ''}. Formato: {"tema":"...","motivadores":["texto 1","texto 2","texto 3"],"dica":"o que a banca deve esperar"}`,
    maxTokens: 900,
  });
  return { tema: String(data.tema || '').slice(0, 200), motivadores: (Array.isArray(data.motivadores) ? data.motivadores : []).map((x) => String(x).slice(0, 600)).slice(0, 4), dica: String(data.dica || '').slice(0, 500) };
}
