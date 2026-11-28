// CATÁLOGO DO ENEM — áreas, matérias e os assuntos que mais caem.
// Também as "trilhas" (curso que a estudante quer: Medicina é a principal) com a ênfase
// de cada área. A ênfase NÃO é o peso oficial de nenhuma universidade (cada edital tem o
// seu e muda de ano para ano): serve para dividir o tempo de estudo e pode ser ajustada.

export const AREAS = {
  natureza: { name: 'Ciências da Natureza', short: 'Natureza', emoji: '🧬' },
  matematica: { name: 'Matemática', short: 'Matemática', emoji: '📐' },
  linguagens: { name: 'Linguagens e Códigos', short: 'Linguagens', emoji: '📚' },
  humanas: { name: 'Ciências Humanas', short: 'Humanas', emoji: '🌎' },
  redacao: { name: 'Redação', short: 'Redação', emoji: '✍️' },
};

/** Matérias. `topics` em ordem aproximada de incidência no ENEM (os primeiros caem mais). */
export const SUBJECTS = {
  biologia: {
    name: 'Biologia', area: 'natureza', emoji: '🧬',
    topics: ['Ecologia e meio ambiente', 'Fisiologia humana', 'Genética e hereditariedade', 'Citologia (célula)', 'Doenças, vírus, bactérias e parasitas', 'Evolução', 'Bioquímica (proteínas, enzimas, metabolismo)', 'Botânica', 'Biotecnologia', 'Zoologia', 'Embriologia e histologia'],
  },
  quimica: {
    name: 'Química', area: 'natureza', emoji: '⚗️',
    topics: ['Química orgânica (funções e reações)', 'Estequiometria e cálculos químicos', 'Soluções e concentrações', 'Química ambiental', 'Eletroquímica (pilhas e eletrólise)', 'Termoquímica', 'Equilíbrio químico e pH', 'Cinética química', 'Ligações e propriedades das substâncias', 'Separação de misturas', 'Radioatividade', 'Atomística e tabela periódica'],
  },
  fisica: {
    name: 'Física', area: 'natureza', emoji: '⚡',
    topics: ['Eletricidade e circuitos', 'Mecânica: cinemática', 'Mecânica: leis de Newton', 'Energia, trabalho e potência', 'Ondulatória e som', 'Óptica', 'Termologia e calor', 'Hidrostática', 'Magnetismo', 'Gravitação', 'Física moderna'],
  },
  matematica: {
    name: 'Matemática', area: 'matematica', emoji: '📐',
    topics: ['Razão, proporção e regra de três', 'Porcentagem e matemática financeira', 'Estatística (média, mediana, moda)', 'Leitura de gráficos e tabelas', 'Geometria plana (áreas e perímetros)', 'Geometria espacial (volumes)', 'Funções (1º e 2º grau)', 'Probabilidade', 'Análise combinatória', 'Escalas e unidades de medida', 'Progressões (PA e PG)', 'Trigonometria', 'Logaritmo e exponencial', 'Geometria analítica'],
  },
  portugues: {
    name: 'Português', area: 'linguagens', emoji: '📝',
    topics: ['Interpretação de texto', 'Gêneros textuais', 'Funções da linguagem', 'Variação linguística', 'Figuras de linguagem', 'Coesão e coerência', 'Gramática no texto'],
  },
  literatura: {
    name: 'Literatura', area: 'linguagens', emoji: '📖',
    topics: ['Modernismo', 'Romantismo', 'Realismo e Naturalismo', 'Literatura contemporânea', 'Barroco e Arcadismo', 'Simbolismo e Parnasianismo'],
  },
  ingles: { name: 'Inglês', area: 'linguagens', emoji: '🇺🇸', topics: ['Interpretação de texto em inglês', 'Vocabulário e falsos cognatos', 'Gêneros (charge, letra de música, notícia)'] },
  espanhol: { name: 'Espanhol', area: 'linguagens', emoji: '🇪🇸', topics: ['Interpretação de texto em espanhol', 'Vocabulário e falsos amigos (heterosemánticos)', 'Gêneros (charge, poema, notícia)'] },
  artes: { name: 'Artes e Educação Física', area: 'linguagens', emoji: '🎨', topics: ['Movimentos artísticos', 'Arte brasileira', 'Corpo, saúde e práticas corporais'] },
  historia: {
    name: 'História', area: 'humanas', emoji: '🏛️',
    topics: ['Brasil República (Era Vargas, ditadura, redemocratização)', 'Brasil Colônia', 'Brasil Império', 'Escravidão e resistência', 'Idade Contemporânea (revoluções, guerras mundiais, Guerra Fria)', 'Idade Moderna', 'Antiguidade e Idade Média', 'Cidadania e direitos humanos'],
  },
  geografia: {
    name: 'Geografia', area: 'humanas', emoji: '🗺️',
    topics: ['Meio ambiente e questões ambientais', 'Urbanização', 'Geopolítica e globalização', 'Agropecuária e questão agrária', 'Climatologia', 'Cartografia', 'Geologia e relevo', 'População e migrações', 'Energia e indústria', 'Hidrografia'],
  },
  filosofia: { name: 'Filosofia', area: 'humanas', emoji: '🤔', topics: ['Ética e moral', 'Filosofia política (contratualistas)', 'Filosofia antiga (Sócrates, Platão, Aristóteles)', 'Filosofia moderna (Descartes, Kant, empiristas)', 'Filosofia contemporânea'] },
  sociologia: { name: 'Sociologia', area: 'humanas', emoji: '👥', topics: ['Cultura, identidade e diversidade', 'Trabalho e sociedade', 'Clássicos (Durkheim, Weber, Marx)', 'Movimentos sociais e cidadania', 'Desigualdade e estratificação', 'Indústria cultural e mídia'] },
  redacao: {
    name: 'Redação', area: 'redacao', emoji: '✍️',
    topics: ['Competência 1: norma culta', 'Competência 2: tema e repertório', 'Competência 3: argumentação', 'Competência 4: coesão', 'Competência 5: proposta de intervenção'],
  },
};

/**
 * Trilhas. `emphasis` = quanto do tempo vai para cada área (relativo). Medicina é a trilha
 * principal: Natureza e Redação pesam mais. Quem quiser trocar escolhe em Configurações.
 */
export const TRACKS = {
  medicina: { name: 'Medicina', emoji: '🩺', theme: 'medicina', emphasis: { natureza: 3.6, redacao: 2.5, matematica: 1.5, linguagens: 1.5, humanas: 1.4 }, hint: 'Natureza (principalmente Biologia e Química) e Redação decidem a vaga.' },
  odontologia: { name: 'Odontologia', emoji: '🦷', theme: 'medicina', emphasis: { natureza: 3, redacao: 2.2, matematica: 2, linguagens: 1.5, humanas: 1.3 }, hint: 'Natureza e Redação com mais peso.' },
  enfermagem: { name: 'Enfermagem', emoji: '💉', theme: 'medicina', emphasis: { natureza: 2.6, redacao: 2.2, matematica: 1.6, linguagens: 1.6, humanas: 1.6 }, hint: 'Biologia em primeiro lugar.' },
  direito: { name: 'Direito', emoji: '⚖️', theme: 'direito', emphasis: { humanas: 3, redacao: 2.6, linguagens: 2.4, matematica: 1.3, natureza: 1 }, hint: 'Humanas, Linguagens e Redação decidem a vaga.' },
  engenharia: { name: 'Engenharia', emoji: '🛠️', theme: 'engenharia', emphasis: { matematica: 3, natureza: 2.6, redacao: 2, linguagens: 1.3, humanas: 1.1 }, hint: 'Matemática e Física pesam mais.' },
  psicologia: { name: 'Psicologia', emoji: '🧠', theme: 'humanas', emphasis: { humanas: 2.4, redacao: 2.4, natureza: 2, linguagens: 2, matematica: 1.4 }, hint: 'Equilíbrio entre Humanas, Biologia e Redação.' },
  outro: { name: 'Outro curso', emoji: '🎓', theme: 'neutro', emphasis: { natureza: 2, matematica: 2, linguagens: 2, humanas: 2, redacao: 2 }, hint: 'Todas as áreas com o mesmo peso (ajuste depois).' },
};

/**
 * Universidades e processos (a estudante marca quantos quiser e escolhe a PRINCIPAL).
 * Sem notas de corte nem regras fixas: elas mudam todo ano — a Pitoquinha sempre manda conferir o edital.
 * `group`: federal | estadual | nacional.
 */
export const TARGETS = [
  { id: 'enem', name: 'ENEM / SISU', group: 'nacional', state: '', info: 'A nota do ENEM é usada no SISU pela maioria das federais.' },
  { id: 'uft', name: 'UFT', group: 'federal', state: 'TO', medicine: true, info: 'Universidade Federal do Tocantins (Medicina em Palmas). Confira no edital do ano como é a seleção.' },
  { id: 'ufnt', name: 'UFNT', group: 'federal', state: 'TO', medicine: true, info: 'Universidade Federal do Norte do Tocantins (Araguaína e Tocantinópolis). Confira no edital do ano como é a seleção.' },
  { id: 'ufpi', name: 'UFPI', group: 'federal', state: 'PI', medicine: true, info: 'Universidade Federal do Piauí (Teresina e campi). Confira no edital do ano como é a seleção para Medicina.' },
  { id: 'ufdpar', name: 'UFDPar', group: 'federal', state: 'PI', medicine: true, info: 'Universidade Federal do Delta do Parnaíba (Parnaíba-PI).' },
  { id: 'ufma', name: 'UFMA', group: 'federal', state: 'MA', medicine: true, info: 'Universidade Federal do Maranhão (São Luís, Imperatriz, Pinheiro).' },
  { id: 'ufc', name: 'UFC', group: 'federal', state: 'CE', medicine: true, info: 'Universidade Federal do Ceará.' },
  { id: 'ufca', name: 'UFCA', group: 'federal', state: 'CE', medicine: true, info: 'Universidade Federal do Cariri.' },
  { id: 'ufpe', name: 'UFPE', group: 'federal', state: 'PE', medicine: true, info: 'Universidade Federal de Pernambuco.' },
  { id: 'univasf', name: 'UNIVASF', group: 'federal', state: 'PE/BA', medicine: true, info: 'Universidade Federal do Vale do São Francisco.' },
  { id: 'ufrn', name: 'UFRN', group: 'federal', state: 'RN', medicine: true, info: 'Universidade Federal do Rio Grande do Norte.' },
  { id: 'ufpb', name: 'UFPB', group: 'federal', state: 'PB', medicine: true, info: 'Universidade Federal da Paraíba.' },
  { id: 'ufcg', name: 'UFCG', group: 'federal', state: 'PB', medicine: true, info: 'Universidade Federal de Campina Grande.' },
  { id: 'ufal', name: 'UFAL', group: 'federal', state: 'AL', medicine: true, info: 'Universidade Federal de Alagoas.' },
  { id: 'ufs', name: 'UFS', group: 'federal', state: 'SE', medicine: true, info: 'Universidade Federal de Sergipe.' },
  { id: 'ufba', name: 'UFBA', group: 'federal', state: 'BA', medicine: true, info: 'Universidade Federal da Bahia.' },
  { id: 'ufpa', name: 'UFPA', group: 'federal', state: 'PA', medicine: true, info: 'Universidade Federal do Pará.' },
  { id: 'unb', name: 'UnB', group: 'federal', state: 'DF', medicine: true, info: 'Universidade de Brasília (tem também o PAS, seriado).' },
  { id: 'uema', name: 'UEMA (PAES)', group: 'estadual', state: 'MA', info: 'Universidade Estadual do Maranhão — vestibular próprio (PAES). Confira o edital do ano.' },
  { id: 'uespi', name: 'UESPI', group: 'estadual', state: 'PI', medicine: true, info: 'Universidade Estadual do Piauí — confira no edital como é a seleção do ano.' },
];
export const targetName = (id) => TARGETS.find((t) => t.id === id)?.name || '';

export const subjectIds = () => Object.keys(SUBJECTS);
export const subjectName = (id) => SUBJECTS[id]?.name || id;
export const validSubject = (id) => Object.prototype.hasOwnProperty.call(SUBJECTS, id);
export const trackOf = (id) => TRACKS[id] || TRACKS.medicina;

/** Matérias de uma área, respeitando a língua estrangeira escolhida. */
export function subjectsOfArea(area, { language = 'ingles' } = {}) {
  return Object.entries(SUBJECTS)
    .filter(([id, s]) => s.area === area && !(id === 'ingles' && language === 'espanhol') && !(id === 'espanhol' && language !== 'espanhol'))
    .map(([id]) => id);
}

/** Palavras que indicam a matéria de uma pergunta (para classificar conversas e fotos). */
const KEYWORDS = {
  biologia: /\b(celula|mitose|meiose|dna|rna|gene|genetic|cromossom|ecolog|cadeia alimentar|fotossintese|respiracao celular|enzima|proteina|virus|bacteria|fung|parasit|evolu|darwin|sangue|coracao|rim|figado|hormoni|sistema (nervoso|digestorio|respiratorio|imune|circulatorio)|vacina|botanic|planta|animal|bioma|mendel|heranca|biotecnolog|clonagem|tecido)\w*/,
  quimica: /\b(mol|molar|estequiometr|reacao quimica|reagente|ph\b|acid|base\b|sal\b|oxid|reduc|eletrolis|pilha|organica|alcano|alceno|hidrocarbon|ester|alcool|cetona|aldeido|isomer|entalpia|termoquimic|equilibrio quimico|concentracao|solucao|soluto|ligacao (ionica|covalente)|tabela periodica|atomo|eletron|radioativ|meia-vida)\w*/,
  fisica: /\b(velocidade|aceleracao|newton|forca|atrito|energia (cinetica|potencial)|trabalho|potencia|circuito|resistor|corrente eletrica|tensao|ohm|onda|frequencia|optica|lente|espelho|refracao|calor|temperatura|dilatacao|pressao|empuxo|magnet|gravita|movimento)\w*/,
  matematica: /\b(porcentagem|regra de tres|proporcao|razao|media|mediana|moda|grafico|funcao|equacao|area|perimetro|volume|probabilidade|combinatoria|permutacao|juros|logaritmo|exponencial|trigonometria|seno|cosseno|pa\b|pg\b|progressao|escala|fracao|raiz|potencia de|geometria)\w*/,
  portugues: /\b(interpretacao|genero textual|funcao da linguagem|variacao linguistica|figura de linguagem|metafora|coesao|coerencia|gramatica|crase|concordancia|regencia|sintaxe)\w*/,
  literatura: /\b(modernismo|romantismo|realismo|naturalismo|barroco|arcadismo|simbolismo|parnasianismo|machado de assis|drummond|clarice|guimaraes rosa|jose de alencar|poema|literatura)\w*/,
  ingles: /\b(ingles|english|vocabulary)\w*/,
  espanhol: /\b(espanhol|espanol)\w*/,
  historia: /\b(colonia|imperio|republica|vargas|ditadura|escravidao|abolicao|revolucao|guerra|idade media|feudal|iluminismo|absolutismo|guerra fria|independencia|historia)\w*/,
  geografia: /\b(urbanizacao|clima|relevo|cartograf|mapa|globalizacao|geopolitic|agropecuaria|bioma|populacao|migracao|hidrografia|geografia|latitude|longitude|fuso)\w*/,
  filosofia: /\b(filosof|socrates|platao|aristoteles|descartes|kant|hobbes|locke|rousseau|nietzsche|etica|moral)\w*/,
  sociologia: /\b(sociolog|durkheim|weber|marx|cultura|movimento social|cidadania|desigualdade|industria cultural|estratificacao)\w*/,
  redacao: /\b(redacao|dissertativ|proposta de intervencao|competencia [1-5]|repertorio sociocultural|tese|introducao|conclusao)\w*/,
};

/** Adivinha a matéria de um texto já normalizado (sem acento, minúsculo). */
export function guessSubject(norm) {
  let best = null; let hits = 0;
  for (const [id, re] of Object.entries(KEYWORDS)) {
    const n = (String(norm).match(new RegExp(re.source, 'g')) || []).length;
    if (n > hits) { best = id; hits = n; }
  }
  return best;
}
