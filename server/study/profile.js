// PERFIL DA ESTUDANTE — nome, curso (trilha), universidades, data da prova e rotina.
import { load, save } from '../core/store.js';
import { TRACKS, TARGETS, targetName } from './catalog.js';

const FILE = 'profile';
export const DEFAULT_PROFILE = {
  studentName: '',
  aiName: 'Pitoquinha',
  track: 'medicina',
  customCourse: '',
  targets: ['enem', 'uft', 'ufnt'],
  mainTarget: 'uft', // a prova MAIS importante (padrão: UFT — Tocantins)
  otherTargets: '',
  examDate: '', // AAAA-MM-DD (ela preenche quando sair o edital)
  hoursPerDay: 4,
  studyDays: [1, 2, 3, 4, 5, 6], // 0 = domingo
  language: 'ingles',
  level: 'intermediario', // iniciante | intermediario | avancado
  goalScore: 0, // meta de nota média (opcional)
  onboarded: false,
  shareProgress: false, // deixar o administrador ver o resumo do progresso (nunca as conversas)
};

const clampNum = (v, min, max, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const str = (v, max = 60) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);

/**
 * Versão das perguntas do primeiro acesso. Quem respondeu numa versão anterior vê as perguntas
 * UMA vez de novo (já preenchidas com o que respondeu); depois nunca mais. (v2: pedido do usuário,
 * que não conseguiu responder direito na primeira vez.)
 */
export const ONBOARD_VERSION = 2;

export function getProfile() {
  const p = { ...DEFAULT_PROFILE, ...load(FILE, {}) };
  if (p.onboarded && (p.onboardVersion || 1) < ONBOARD_VERSION) p.onboarded = false;
  if (p.mainTarget && !p.targets.includes(p.mainTarget)) p.targets = [p.mainTarget, ...p.targets]; // a principal sempre aparece marcada
  return p;
}

export function updateProfile(patch = {}) {
  const cur = getProfile();
  const p = { ...cur };
  if ('studentName' in patch) p.studentName = str(patch.studentName, 40);
  if ('aiName' in patch) p.aiName = str(patch.aiName, 30) || 'Pitoquinha';
  if ('track' in patch && TRACKS[patch.track]) p.track = patch.track;
  if ('customCourse' in patch) p.customCourse = str(patch.customCourse, 50);
  if ('targets' in patch && Array.isArray(patch.targets)) p.targets = patch.targets.filter((t) => TARGETS.some((x) => x.id === t)).slice(0, 20);
  if ('mainTarget' in patch && TARGETS.some((x) => x.id === patch.mainTarget)) p.mainTarget = patch.mainTarget;
  if (p.mainTarget && !p.targets.includes(p.mainTarget)) p.targets = [p.mainTarget, ...p.targets].slice(0, 20);
  if ('otherTargets' in patch) p.otherTargets = str(patch.otherTargets, 120);
  if ('examDate' in patch) p.examDate = /^\d{4}-\d{2}-\d{2}$/.test(String(patch.examDate)) ? String(patch.examDate) : '';
  if ('hoursPerDay' in patch) p.hoursPerDay = clampNum(patch.hoursPerDay, 0.5, 14, cur.hoursPerDay);
  if ('studyDays' in patch && Array.isArray(patch.studyDays)) { const d = [...new Set(patch.studyDays.map(Number).filter((x) => x >= 0 && x <= 6))].sort(); if (d.length) p.studyDays = d; }
  if ('language' in patch) p.language = patch.language === 'espanhol' ? 'espanhol' : 'ingles';
  if ('level' in patch && ['iniciante', 'intermediario', 'avancado'].includes(patch.level)) p.level = patch.level;
  if ('goalScore' in patch) p.goalScore = clampNum(patch.goalScore, 0, 1000, 0);
  if ('shareProgress' in patch) p.shareProgress = !!patch.shareProgress;
  if ('onboarded' in patch) { p.onboarded = !!patch.onboarded; if (p.onboarded) p.onboardVersion = ONBOARD_VERSION; }
  return save(FILE, p);
}

/** Dias até a prova (null se a data não foi informada ou já passou). */
export function daysToExam(p = getProfile(), now = new Date()) {
  if (!p.examDate) return null;
  const d = Math.ceil((Date.parse(`${p.examDate}T12:00:00-03:00`) - now.getTime()) / 86400000);
  return d >= 0 ? d : null;
}

export const courseName = (p = getProfile()) => (p.track === 'outro' && p.customCourse ? p.customCourse : TRACKS[p.track]?.name || 'Medicina');
export const mainTargetName = (p = getProfile()) => targetName(p.mainTarget) || 'ENEM / SISU';
export function targetsLabel(p = getProfile()) {
  const names = p.targets.map((t) => TARGETS.find((x) => x.id === t)?.name).filter(Boolean);
  if (p.otherTargets) names.push(p.otherTargets);
  return names.join(', ');
}
