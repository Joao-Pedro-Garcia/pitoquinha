// ENTRAR / CRIAR CONTA — cada pessoa tem a sua conta (nome + senha de 4 a 8 números).
// A primeira conta do aparelho é a do administrador (quem instalou e cola as chaves da IA).
// Quem entra uma vez fica conectado: não precisa entrar de novo nem responder nada de novo.
import { api } from '../core/api.js';
import { toast } from './dom.js';

const box = () => document.getElementById('onboarding');

/** Mostra a tela de entrar; resolve quando alguém entrou (a página recarrega em seguida). */
export async function showAuth() {
  const a = await api.get('/api/auth');
  const el = box();
  el.hidden = false;
  const shell = (inner) => `<div class="ob"><img class="ob-logo" src="/icons/icon.svg" alt="">${inner}</div>`;
  const done = (name) => { toast(`Oi, ${name}! 💚`); setTimeout(() => location.reload(), 500); };

  const pinField = (id, label = 'Senha (4 a 8 números)') => `<label class="field">${label}<input class="input pin" id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" placeholder="••••"></label>`;

  const create = (admin) => {
    el.innerHTML = shell(`
      <h1>${admin ? 'Vamos configurar a Pitoquinha' : 'Criar minha conta'}</h1>
      <p class="lead">${admin ? 'Esta é a conta do <b>administrador</b> (quem instalou). Só ela cola as chaves grátis da IA e cuida das outras contas.' : 'Tudo o que você fizer fica salvo só para você: suas respostas, seu plano, seu progresso e seus dias de estudo.'}</p>
      <div class="card">
        <label class="field">Seu nome<input class="input" id="au-name" maxlength="30" autocomplete="given-name" placeholder="Ex.: Helena"></label>
        ${pinField('au-pin')}
        ${pinField('au-pin2', 'Repita a senha')}
        <button class="btn block" type="button" id="au-go" style="margin-top:12px">Criar conta</button>
      </div>
      ${a.hasUsers ? '<button class="link" type="button" id="au-back">‹ Já tenho conta</button>' : ''}
      <p class="small muted" style="text-align:center">Guarde a senha. Se esquecer, o administrador cria uma nova para você.</p>`);
    el.querySelector('#au-back')?.addEventListener('click', pick);
    el.querySelector('#au-go').onclick = async () => {
      const name = el.querySelector('#au-name').value.trim(); const pin = el.querySelector('#au-pin').value; const pin2 = el.querySelector('#au-pin2').value;
      if (pin !== pin2) { toast('As senhas não são iguais.'); return; }
      try { const r = await api.post('/api/auth/register', { name, pin }); done(r.user.name); } catch (err) { toast(err.message, 5000); }
    };
    setTimeout(() => el.querySelector('#au-name')?.focus(), 100);
  };

  const pick = () => {
    el.innerHTML = shell(`
      <h1>Entrar 📚</h1>
      <p class="lead">Entre uma vez e pronto: fica salvo neste aparelho.</p>
      <div class="card">
        <label class="field">Seu nome<input class="input" id="au-name" maxlength="30" autocomplete="username"></label>
        ${pinField('au-pin', 'Sua senha')}
        <button class="btn block" type="button" id="au-go" style="margin-top:12px">Entrar</button>
      </div>
      ${a.signupAllowed ? '<button class="btn ghost block" type="button" id="au-new">＋ Sou nova(o) aqui — criar conta</button>' : '<p class="small muted" style="text-align:center">Para criar uma conta nova, fale com o administrador.</p>'}
      <p class="small muted" style="text-align:center">Esqueceu a senha? O administrador cria uma nova para você.</p>`);
    const pinEl = el.querySelector('#au-pin');
    const go = async () => { try { const r = await api.post('/api/auth/login', { name: el.querySelector('#au-name').value, pin: pinEl.value }); done(r.user.name); } catch (err) { pinEl.value = ''; toast(err.message, 5000); } };
    el.querySelector('#au-go').onclick = go;
    pinEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.querySelector('#au-new')?.addEventListener('click', () => create(false));
    setTimeout(() => el.querySelector('#au-name')?.focus(), 100);
  };

  if (!a.hasUsers) create(true); else pick();
}
