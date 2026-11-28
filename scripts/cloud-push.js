// Envia AGORA todos os dados desta Pitoquinha (do celular) para a cópia na nuvem (GitHub), para o
// servidor na internet começar com tudo o que já existe. Uso (no Termux, dentro da pasta pitoquinha):
//   PITOQUINHA_SYNC_REPO=usuario/pitoquinha-dados PITOQUINHA_SYNC_TOKEN=github_pat_... node scripts/cloud-push.js
const cloud = await import('../server/core/cloud-sync.js');
if (!cloud.enabled()) { console.log('\n  Falta PITOQUINHA_SYNC_REPO e/ou PITOQUINHA_SYNC_TOKEN (veja docs/HOSPEDAGEM.md).\n'); process.exit(1); }
try {
  await cloud.pull(); // pega a versão atual (se existir) para atualizar por cima
  await cloud.push();
  console.log(`\n  Pronto: dados enviados para ${cloud.syncStatus().repo}.\n`);
} catch (err) { console.log(`\n  Não consegui enviar: ${err.message}\n`); process.exit(1); }
