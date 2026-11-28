// Conversas estilo ChatGPT: título, mensagens, categorias, busca, renomear,
// apagar e dados sensíveis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestEnv } from './helpers/setup.js';

setupTestEnv('conversations');

const { categoryOf } = await import('../server/core/conversations.js');
const chats = await import('../server/core/chats.js');
const { getSettings, updateSettings } = await import('../server/core/settings.js');

test('categoria: cada matéria/assunto vai para a sua categoria', () => {
  assert.equal(categoryOf({ intent: 'conversation.study', subject: 'biologia' }), 'biologia');
  assert.equal(categoryOf({ intent: 'conversation.vision', subject: 'historia' }), 'humanas');
  assert.equal(categoryOf({ intent: 'conversation', subject: 'literatura' }), 'linguagens');
  assert.equal(categoryOf({ intent: 'task.add', module: 'LEMBRETES' }), 'tarefas');
  assert.equal(categoryOf({ intent: 'plan.today' }), 'plano');
  assert.equal(categoryOf({ intent: 'conversation', tone: 'desabafo' }), 'desabafo');
  assert.equal(categoryOf({ intent: 'conversation', tone: 'normal' }), 'conversa');
  assert.equal(categoryOf({ intent: 'system.status' }), 'sistema');
});

test('título automático a partir da primeira mensagem (sem o nome da IA)', () => {
  assert.equal(chats.makeTitle('pitoquinha, me explica mitose'), 'Me explica mitose');
  assert.equal(chats.makeTitle(''), 'Nova conversa');
  assert.ok(chats.makeTitle('a'.repeat(80)).length <= 42);
});

test('conversa: grava pergunta e resposta, guarda categorias e aparece primeiro na lista', () => {
  const id = chats.newId();
  chats.append(id, 'Pitoquinha, quanto é 25% de 80?', { intent: 'conversation.study', subject: 'matematica', text: 'É 20.' });
  chats.append(id, 'me lembra de revisar amanhã', { intent: 'task.add', module: 'LEMBRETES', text: 'Certo.' });
  const c = chats.get(id);
  assert.equal(c.title, 'Quanto é 25% de 80?');
  assert.equal(c.messages.length, 4);
  assert.deepEqual(c.categories, ['matematica', 'tarefas']);
  assert.equal(chats.list()[0].id, id);
  assert.equal(chats.historyFor(id).at(-1).role, 'assistant');
});

test('conversas separadas não se misturam; filtro por categoria e busca pelo título', () => {
  const a = chats.newId(); const b = chats.newId();
  chats.append(a, 'O que é mitose?', { intent: 'conversation.study', subject: 'biologia', text: 'Divisão celular.' });
  chats.append(b, 'estou cansada hoje', { intent: 'conversation', tone: 'desabafo', text: 'Sinto muito.' });
  assert.ok(chats.get(a).messages.every((m) => !/cansada/.test(m.text)));
  assert.ok(chats.list({ category: 'desabafo' }).some((c) => c.id === b));
  assert.ok(!chats.list({ category: 'desabafo' }).some((c) => c.id === a));
  assert.ok(chats.list({ q: 'cansada' }).some((c) => c.id === b));
  assert.ok(chats.categoriesInUse().some((c) => c.id === 'desabafo'));
});

test('dados sensíveis nunca são gravados (nem no título)', () => {
  const id = chats.newId();
  chats.append(id, 'minha senha é 1234', { intent: 'memory.remember', module: 'MEMÓRIA', text: 'segredo', sensitive: true });
  const c = chats.get(id);
  assert.doesNotMatch(JSON.stringify(c), /1234|segredo/);
  assert.equal(c.title, 'Conversa protegida');
});

test('renomear e apagar uma conversa não afeta as outras', () => {
  const a = chats.newId(); const b = chats.newId();
  chats.append(a, 'primeira', { intent: 'conversation', module: 'CÉREBRO', text: 'ok' });
  chats.append(b, 'segunda', { intent: 'conversation', module: 'CÉREBRO', text: 'ok' });
  assert.equal(chats.rename(a, '  Minha conversa  ').title, 'Minha conversa');
  assert.equal(chats.rename(a, '   '), null);
  assert.equal(chats.remove(b), true);
  assert.equal(chats.get(b), null);
  assert.equal(chats.get(a).title, 'Minha conversa');
  assert.equal(chats.remove('nao-e-um-id'), false);
});

test('configurações continuam as mesmas depois de salvar', () => {
  updateSettings({ voice: { rate: 1.3, autoSpeak: 'sempre' }, study: { focusMin: 40 } });
  const s = getSettings();
  assert.equal(s.voice.rate, 1.3);
  assert.equal(s.voice.autoSpeak, 'sempre');
  assert.equal(s.study.focusMin, 40);
});
