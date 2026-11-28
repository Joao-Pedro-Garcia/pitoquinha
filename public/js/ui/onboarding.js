// PRIMEIRO ACESSO — conhecer a estudante: nome, curso, onde quer passar, rotina, como aprende
// e conectar a IA grátis. No fim, o plano da semana já está montado.
import { api } from '../core/api.js';
import { esc, toast } from './dom.js';
import { app, cat, loadCatalog, loadingHTML } from './shared.js';
import { profileForm, bindProfileForm, readProfileForm, aiBlockHTML, bindAiBlock } from './settings.js';
import { styleQuiz } from './study-views.js';

export async function showOnboarding({ onDone } = {}) {
  await loadCatalog();
  const box = document.getElementById('onboarding');
  box.hidden = false;
  let profile = await api.get('/api/profile');
  if (!profile.studentName && app.me?.name) profile = await api.put('/api/profile', { studentName: app.me.name });
  // As chaves da IA são só do administrador (quem instalou); as outras pessoas não veem essa etapa.
  const admin = !app.me || app.me.role === 'admin';
  const steps = admin ? ['oi', 'perfil', 'metodo', 'ia', 'fim'] : ['oi', 'perfil', 'metodo', 'fim'];
  let i = 0;
  const dots = () => `<div class="ob-steps">${steps.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>`;
  const draw = async () => {
    const step = steps[i];
    if (step === 'oi') {
      box.innerHTML = `<div class="ob">${dots()}
        <img class="ob-logo" src="/icons/icon.svg" alt="">
        <h1>Oi! Eu sou a Pitoquinha 💚</h1>
        <p class="lead">Vou ser a sua parceira de estudos até a aprovação: tiro dúvidas por voz ou foto, crio questões no estilo ENEM, monto seu plano, corrijo redação e descubro qual jeito de estudar funciona melhor para você.</p>
        <label class="field">Como você quer que eu te chame?<input class="input" id="ob-name" maxlength="40" value="${esc(profile.studentName)}" placeholder="Seu nome ou apelido" autocomplete="given-name"></label>
        <button class="btn block" type="button" id="ob-next">Vamos lá →</button></div>`;
      box.querySelector('#ob-next').onclick = async () => {
        const n = box.querySelector('#ob-name').value.trim();
        if (!n) { toast('Me diz seu nome? 🙂'); return; }
        profile = await api.put('/api/profile', { studentName: n });
        i++; draw();
      };
      setTimeout(() => box.querySelector('#ob-name')?.focus(), 100);
    } else if (step === 'perfil') {
      box.innerHTML = `<div class="ob">${dots()}<h1>Seu objetivo, ${esc(profile.studentName)} 🎯</h1><p class="lead">Com isso eu monto a semana e escolho o que estudar primeiro. Dá para mudar depois em Configurações.</p>
        <div class="card">${profileForm(profile, cat(), { compact: true })}</div>
        <div class="grid2"><button class="btn ghost" type="button" id="ob-back">← Voltar</button><button class="btn" type="button" id="ob-next">Continuar →</button></div></div>`;
      bindProfileForm(box);
      box.querySelector('#ob-back').onclick = () => { i--; draw(); };
      box.querySelector('#ob-next').onclick = async () => {
        const data = readProfileForm(box);
        if (!data.studyDays.length) { toast('Escolha pelo menos um dia de estudo.'); return; }
        try { profile = await api.put('/api/profile', data); i++; draw(); } catch (err) { toast(err.message); }
      };
    } else if (step === 'metodo') {
      box.innerHTML = `<div class="ob">${dots()}<h1>Como você aprende melhor? 🔬</h1><p class="lead">Existem 10 métodos de estudo. Estas perguntas me dão o ponto de partida; depois eu testo cada um com você e descubro o seu de verdade.</p><div class="card" id="ob-quiz"></div><button class="link" type="button" id="ob-skip">Pular por enquanto</button></div>`;
      styleQuiz(() => { i++; draw(); }, { container: box.querySelector('#ob-quiz') });
      box.querySelector('#ob-skip').onclick = () => { i++; draw(); };
    } else if (step === 'ia') {
      box.innerHTML = `<div class="ob">${dots()}<h1>Ligar a minha inteligência 🧠</h1><p class="lead">É grátis, sem cartão. Com o Groq eu converso, escuto sua voz e crio questões; com o Gemini eu enxergo as fotos das suas questões e redações.</p><div class="card">${loadingHTML()}</div></div>`;
      const html = await aiBlockHTML();
      box.innerHTML = `<div class="ob">${dots()}<h1>Ligar a minha inteligência 🧠</h1><p class="lead">É grátis, sem cartão. Com o Groq eu converso, escuto sua voz e crio questões; com o Gemini eu enxergo as fotos das suas questões e redações.</p><div class="card">${html}</div>
        <div class="grid2"><button class="btn ghost" type="button" id="ob-later">Fazer depois</button><button class="btn" type="button" id="ob-next">Continuar →</button></div></div>`;
      bindAiBlock(box);
      box.querySelector('#ob-later').onclick = () => { i++; draw(); };
      box.querySelector('#ob-next').onclick = () => { i++; draw(); };
    } else {
      await api.post('/api/plan/rebuild');
      profile = await api.put('/api/profile', { onboarded: true });
      box.innerHTML = `<div class="ob">${dots()}<img class="ob-logo" src="/icons/icon.svg" alt=""><h1>Tudo pronto, ${esc(profile.studentName)}! 🎉</h1>
        <p class="lead">Seu plano da semana está montado. Na tela inicial você vê a <b>Missão de hoje</b>: toque num bloco para começar a sessão. Ao terminar, me diga como foi — é assim que eu aprendo o seu jeito.</p>
        <div class="card soft small">💡 Dica: tire uma <b>📷 foto de qualquer questão</b> que estiver difícil. Eu identifico a matéria, resolvo passo a passo e mostro a pegadinha.</div>
        <button class="btn block" type="button" id="ob-go">Começar a estudar</button></div>`;
      box.querySelector('#ob-go').onclick = () => { box.hidden = true; box.innerHTML = ''; onDone?.(); };
    }
  };
  draw();
}
