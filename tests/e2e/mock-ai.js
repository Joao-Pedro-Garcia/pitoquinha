// IA SIMULADA para os testes (este ambiente não tem internet): imita o Groq (formato OpenAI)
// e o Google Gemini. Uso: node tests/e2e/mock-ai.js [porta]  →  GROQ_BASE=http://127.0.0.1:PORTA/groq  GEMINI_BASE=http://127.0.0.1:PORTA/gemini
import http from 'node:http';

const Q = (n, topic) => ({ questions: Array.from({ length: n }, (_, i) => ({
  statement: `Questão simulada ${i + 1} sobre ${topic}. Em um experimento escolar, uma estudante observou um fenômeno e anotou os resultados. Qual alternativa explica corretamente o que ela observou?`,
  options: ['A explicação correta do fenômeno', 'Uma confusão comum de conceito', 'Um erro de unidade', 'Uma inversão de causa e efeito', 'Uma generalização indevida'],
  answer: 'A', explanation: 'A alternativa A está certa porque descreve o fenômeno; as outras trazem erros típicos.', topic,
})) });

function reply(system, user, hasImage) {
  if (/revisora de questões/i.test(system)) {
    const blocks = String(user).split(/Questão (\d+):/).slice(1);
    const respostas = [];
    for (let k = 0; k < blocks.length; k += 2) {
      const lines = blocks[k + 1].split('\n');
      const right = lines.find((l) => /A explicação correta do fenômeno/.test(l)) || '';
      respostas.push({ i: Number(blocks[k]), letra: (right.match(/^([A-E])\)/) || [])[1] || 'A' });
    }
    return JSON.stringify({ respostas });
  }
  if (/resumo da semana/i.test(system)) return 'Semana boa! Você manteve o ritmo e os acertos subiram. Foco da próxima semana: revisar os erros de Química.';
  if (/flashcards/i.test(user)) return JSON.stringify({ cards: [{ front: 'O que é mitose?', back: 'Divisão celular que gera duas células iguais.' }, { front: 'Onde ocorre a respiração celular?', back: 'Na mitocôndria.' }, { front: 'O que é meiose?', back: 'Divisão que gera 4 células com metade dos cromossomos.' }], topic: 'Citologia' });
  if (/questão\(ões\)|questoes|"questions"/i.test(system + user)) { const n = Number((user.match(/Crie (\d+)/) || [])[1] || 3); const t = (user.match(/assunto: ([^.]+)/) || [])[1] || 'geral'; return JSON.stringify(Q(n, t)); }
  if (/corretora experiente/i.test(system)) return JSON.stringify({ transcricao: hasImage ? 'Texto transcrito da foto.' : undefined, tema_identificado: 'Desafios da saúde pública', competencias: [{ nota: 160, comentario: 'Poucos desvios.' }, { nota: 160, comentario: 'Bom repertório.' }, { nota: 120, comentario: 'Argumentos pouco desenvolvidos.' }, { nota: 160, comentario: 'Boa coesão.' }, { nota: 120, comentario: 'Falta detalhamento.' }], pontos_fortes: ['Boa introdução'], melhorias: ['Detalhar a proposta'], intervencao: { agente: true, acao: true, modo: true, finalidade: true, detalhamento: false }, reescrita_sugerida: 'Exemplo de parágrafo.', resumo: 'Redação boa, com espaço para crescer.' });
  if (/propostas de redação/i.test(system)) return JSON.stringify({ tema: 'Os desafios do acesso à saúde mental no Brasil', motivadores: ['Texto 1 genérico.', 'Texto 2 genérico.'], dica: 'Fale de acesso e estigma.' });
  if (/extrai, de UMA mensagem/i.test(system)) return '{"fatos":[]}';
  if (hasImage) return 'Matéria: Biologia — Citologia. A questão pede a organela da respiração celular. Resolução passo a passo: … Resposta: alternativa D (mitocôndria).';
  return `Claro! Explicação simulada sobre: ${String(user).slice(0, 80)}. Primeiro… depois… Entendeu? Quer que eu faça uma questão?`;
}

const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const json = (o, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/groq/models') return json({ data: [{ id: 'llama-3.3-70b-versatile' }, { id: 'openai/gpt-oss-120b' }, { id: 'whisper-large-v3-turbo' }, { id: 'meta-llama/llama-4-scout-17b-16e-instruct' }] });
  if (url.pathname === '/groq/audio/transcriptions') return json({ text: 'O que é mitose?' });
  if (url.pathname === '/groq/chat/completions') {
    const b = JSON.parse(raw.toString() || '{}');
    const sys = b.messages?.[0]?.content || '';
    const last = b.messages?.[b.messages.length - 1]?.content;
    const hasImage = Array.isArray(last) && last.some((p) => p.type === 'image_url');
    const user = Array.isArray(last) ? last.map((p) => p.text || '').join(' ') : String(last || '');
    return json({ choices: [{ message: { content: reply(sys, user, hasImage) } }] });
  }
  if (url.pathname === '/gemini/models') return json({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] });
  if (/^\/gemini\/models\/.+:generateContent$/.test(url.pathname)) {
    const b = JSON.parse(raw.toString() || '{}');
    const sys = b.systemInstruction?.parts?.[0]?.text || '';
    const lastParts = b.contents?.[b.contents.length - 1]?.parts || [];
    const hasImage = lastParts.some((p) => p.inline_data);
    const user = lastParts.map((p) => p.text || '').join(' ');
    return json({ candidates: [{ content: { parts: [{ text: reply(sys, user, hasImage) }] } }] });
  }
  json({ error: { message: 'rota simulada inexistente' } }, 404);
});
const port = Number(process.argv[2] || 3999);
server.listen(port, '127.0.0.1', () => console.log(`IA simulada em http://127.0.0.1:${port}`));
