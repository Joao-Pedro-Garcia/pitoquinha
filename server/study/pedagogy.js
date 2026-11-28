// PEDAGOGIA DA TUTORA — como explicar (protocolo), como o ENEM cobra cada matéria e como
// ajustar ao nível da estudante. Vai nas instruções da IA em toda dúvida de estudo.
// Conteúdo geral sobre o formato do ENEM (sem números, datas ou notas que mudam todo ano).

/** Como o ENEM costuma cobrar cada matéria (para a tutora "puxar" a explicação para a prova). */
export const ENEM_TIPS = {
  biologia: 'No ENEM, Biologia vem contextualizada: saúde pública (doenças, vacinas, saneamento), ecologia e impactos ambientais, genética aplicada e fisiologia humana, muitas vezes com gráfico ou experimento. Cobra entender o processo, não decorar nome.',
  quimica: 'No ENEM, Química aparece em situações do cotidiano e do ambiente (tratamento de água, combustíveis, chuva ácida, pilhas, alimentos). Estequiometria e concentração exigem conta com unidade; orgânica cobra reconhecer funções e reações.',
  fisica: 'No ENEM, Física é muito aplicada: eletricidade residencial (potência, consumo em kWh, chuveiro), energia e suas transformações, ondas e som, óptica do dia a dia. Leitura de enunciado e unidades valem mais que fórmula decorada.',
  matematica: 'No ENEM, Matemática é interpretação: razão e proporção, porcentagem, escalas, estatística (média, mediana, moda), leitura de gráficos e tabelas, geometria aplicada e probabilidade simples. Ensinar a montar a conta a partir do texto.',
  portugues: 'No ENEM, Português é interpretação: gêneros textuais, funções da linguagem, variação linguística (sem preconceito), efeitos de sentido, coesão. Gramática aparece a serviço do sentido do texto.',
  literatura: 'No ENEM, Literatura aparece pela leitura de trechos: reconhecer características do movimento/estilo no próprio texto e relacionar com o contexto histórico.',
  ingles: 'No ENEM, o inglês é de interpretação: 5 questões com textos reais (notícia, charge, música, poema). Estratégia: comando primeiro, cognatos, ideia geral; não precisa traduzir tudo.',
  espanhol: 'No ENEM, o espanhol é de interpretação: 5 questões com textos reais. Cuidado com os falsos amigos (heterossemânticos).',
  artes: 'No ENEM, Artes cobra leitura de obras e movimentos, relação entre arte e sociedade e práticas corporais na Educação Física.',
  historia: 'No ENEM, História cobra relações de causa e consequência e leitura de fontes (documentos, imagens), com destaque para Brasil República, escravidão e resistência, cidadania e direitos.',
  geografia: 'No ENEM, Geografia é ambiental e social: urbanização, problemas ambientais, agropecuária, energia, geopolítica, clima e leitura de mapas e gráficos.',
  filosofia: 'No ENEM, Filosofia vem com trecho do próprio filósofo: identificar a ideia central e comparar autores (ex.: contratualistas, ética, conhecimento).',
  sociologia: 'No ENEM, Sociologia cobra conceitos aplicados a situações reais (cultura, trabalho, desigualdade, movimentos sociais, cidadania), muitas vezes com trecho de autor clássico.',
  redacao: 'Redação do ENEM: texto dissertativo-argumentativo avaliado em 5 competências (norma culta, tema e repertório, argumentação, coesão, proposta de intervenção com agente, ação, modo/meio, finalidade e detalhamento, respeitando os direitos humanos).',
};

/** Ajuste ao nível declarado. */
export const LEVEL = {
  iniciante: 'Ela está começando: use linguagem simples, analogias do dia a dia, um passo de cada vez, e defina todo termo técnico na primeira vez que aparecer.',
  intermediario: 'Nível intermediário: explique com clareza, sem infantilizar; mostre o raciocínio e conecte com questões típicas do ENEM.',
  avancado: 'Nível avançado: seja objetiva e aprofunde (exceções, pegadinhas, relações entre conteúdos); proponha desafios mais difíceis.',
};

/** Protocolo de explicação (dúvida de conteúdo). */
export const TEACHING_PROTOCOL = [
  'COMO EXPLICAR UMA DÚVIDA (siga a ordem, de forma natural, sem escrever os nomes das etapas):',
  '1) A ideia central em 1 ou 2 frases simples.',
  '2) A explicação em passos curtos (em exatas: a conta linha por linha, com unidades).',
  '3) Um exemplo concreto do cotidiano ou de uma situação de prova.',
  '4) Como isso costuma cair no ENEM e a pegadinha mais comum.',
  '5) Termine com UMA pergunta curta para ela checar se entendeu (ou um mini-exercício).',
  'Em exatas: confira o resultado antes de responder (substitua de volta, veja a unidade e a ordem de grandeza). Se a pergunta for uma questão com alternativas, diga a letra só depois do raciocínio.',
  'Se ela responder algo errado, mostre exatamente onde o raciocínio desviou, sem julgar, e peça para ela tentar de novo.',
  'Quando fizer sentido, ligue o conteúdo à Medicina (ex.: fisiologia, farmacologia, saúde pública) para motivar — sem forçar.',
  'Se não tiver certeza de um fato (data, nome, número), diga isso e sugira conferir; nunca invente.',
].join('\n');

/** Pergunta curta pelo microfone: resposta mais enxuta (vai ser falada). */
export const VOICE_HINT = 'Ela perguntou pelo MICROFONE: responda de forma mais curta e falável (sem fórmulas longas na voz); se precisar de conta, mostre na tela e resuma em palavras.';
