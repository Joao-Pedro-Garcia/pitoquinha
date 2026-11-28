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

/** Palavras que indicam a matéria de uma pergunta (para classificar conversas e fotos). Texto já sem acento. */
const KEYWORDS = {
  biologia: /\b(celula\w*|mitose|meiose|dna|rna|gene\w*|genetic\w*|cromossom\w*|ecolog\w*|cadeia alimentar|teia alimentar|fotossintese|respiracao celular|fermentacao|enzima\w*|proteina\w*|virus|viroses?|bacteria\w*|fung\w*|parasit\w*|protozoar\w*|verme\w*|evolu\w*|darwin\w*|lamarck\w*|seleção natural|selecao natural|sangue|coracao|rins?|figado|hormon\w*|sistema (nervoso|digestorio|digestivo|respiratorio|imune|imunologico|circulatorio|excretor|endocrino|reprodutor|urinario)|vacina\w*|soro|anticorpo\w*|botanic\w*|planta\w*|raiz|caule|folha\w*|mendel\w*|heranca|alelo\w*|genotipo|fenotipo|heterozigot\w*|homozigot\w*|dominante|recessiv\w*|biotecnolog\w*|clonagem|transgenic\w*|tecido\w*|mitocondri\w*|ribossom\w*|lisossom\w*|nucleo|membrana plasmatica|organela\w*|cloroplast\w*|dengue|zika|chikungunya|malaria|esquistossomose|doenca de chagas|leishmaniose|sus|osmose|difusao|ciclo do carbono|ciclo do nitrogenio|nicho|habitat|populacao de|comunidade biologica|sucessao ecologica|eutrofizacao|neuronio\w*|sinapse|glicose|insulina|diabetes|embriao|embriologia|gameta\w*|fecundacao|anatomia|fisiologia|homeostase|cancer|tumor|mutacao|crispr|pcr)\b/,
  quimica: /\b(mol|mols|molar|molaridade|estequiometr\w*|reacao quimica|reacoes quimicas|reagente\w*|produto da reacao|ph|poh|acid\w*|bases?|sal|sais|oxid\w*|reduc\w*|redox|nox|eletrolis\w*|pilha\w*|bateria|catodo|anodo|organica|organico|alcan\w*|alcen\w*|alcin\w*|hidrocarbonet\w*|ester\w*|alcool|alcoois|cetona\w*|aldeido\w*|acido carboxilico|amina\w*|amida\w*|isomer\w*|polimer\w*|entalpia|termoquimic\w*|exotermic\w*|endotermic\w*|equilibrio quimico|le chatelier|concentracao|solucao|solucoes|soluto|solvente|diluicao|titulacao|ligac\w* (ionica|covalente|metalica)|ligacoes quimicas|tabela periodica|atomo\w*|eletron\w*|proton\w*|neutron\w*|isotopo\w*|radioativ\w*|meia vida|decaimento|massa molar|numero de avogadro|avogadro|cinetica|catalisador\w*|velocidade de reacao|combustao|gases ideais|pv ?= ?nrt|densidade de solucao|chuva acida|efeito estufa quimic\w*|funcoes inorganicas|funcoes organicas|tampao|hidrolise|kps|ka|kc|kp)\b/,
  fisica: /\b(velocidade media|velocidade|aceleracao|newton\w*|forca\w*|atrito|energia (cinetica|potencial|mecanica|termica)|trabalho de uma forca|potencia eletrica|potencia|circuito\w*|resistor\w*|resistencia eletrica|corrente eletrica|tensao eletrica|ddp|ohm|watt\w*|kwh|quilowatt\w*|eletricidade|eletrodinamica|eletrostatica|eletromagnetismo|onda\w*|frequencia|comprimento de onda|optica|lente\w*|espelho\w*|refracao|reflexao|dispersao da luz|calor|temperatura|dilatacao|calorimetria|calor especifico|pressao|empuxo|arquimedes|stevin|pascal|magnet\w*|campo magnetico|campo eletrico|carga eletrica|coulomb|gravita\w*|queda livre|lancamento|movimento uniforme|mru|mruv|cinematica|dinamica|estatica|torque|alavanca|impulso|quantidade de movimento|colisao|momento linear|efeito doppler|som|decibe\w*|ressonancia|termodinamica|maquina termica|rendimento|entropia|relatividade|efeito fotoeletrico|fisica moderna|chuveiro eletrico|consumo de energia|conta de luz|usina\w*|gerador\w*|transformador\w*)\b/,
  matematica: /\b(regra de tres|conta de|porcentagem|porcento|%|regra de tres|proporcao|proporcional|razao|media aritmetica|media|mediana|moda|desvio padrao|grafico\w*|tabela\w* de dados|funcao|funcoes|equacao|equacoes|inequac\w*|area|perimetro|volume|probabilidade|combinatoria|permutac\w*|arranjo\w*|combinac\w*|juros|juro simples|juros compostos|logaritmo\w*|log|exponencial|trigonometria|seno|cosseno|tangente|pa|pg|progressao|progressoes|escala|fracao|fracoes|raiz quadrada|potencia de|potenciacao|geometria|triangulo\w*|circunferencia|circulo|pitagoras|teorema|prisma\w*|cilindro\w*|cone\w*|esfera\w*|piramide\w*|cubo|paralelepipedo|matriz\w*|determinante\w*|sistema linear|polinomio\w*|bhaskara|delta|vertice|plano cartesiano|reta|parabola|estatistica|conjunto\w*|mmc|mdc|divisor\w*|multiplo\w*|numero primo|primos|unidade\w* de medida|converter unidade\w*|conversao)\b/,
  portugues: /\b(interpretacao( de texto)?|genero\w* textua\w*|funcao da linguagem|funcoes da linguagem|variacao linguistica|figura\w* de linguagem|metafora|metonimia|ironia|hiperbole|eufemismo|antitese|paradoxo|prosopopeia|personificacao|coesao|coerencia|gramatica|crase|concordancia|regencia|sintaxe|sujeito|predicado|oracao|oracoes|conjunc\w*|pronome\w*|verbo\w*|substantivo\w*|adjetivo\w*|adverbio\w*|pontuacao|virgula|acentuacao|ortografia|texto argumentativo|texto dissertativo|charge|cronica|tirinha|intertextualidade|norma padrao|norma culta|denotacao|conotacao|semantica|polissemia|ambiguidade)\b/,
  literatura: /\b(modernismo|modernista\w*|romantismo|romantic\w*|realismo|realista\w*|naturalismo|barroco|arcadismo|simbolismo|parnasianismo|trovadorismo|humanismo|quinhentismo|pre modernismo|machado de assis|dom casmurro|memorias postumas|drummond|clarice lispector|guimaraes rosa|jose de alencar|graciliano|vidas secas|jorge amado|cecilia meireles|manuel bandeira|oswald|mario de andrade|semana de arte moderna|gregorio de matos|alvares de azevedo|castro alves|goncalves dias|olavo bilac|cruz e sousa|joao cabral|morte e vida severina|euclides da cunha|os sertoes|lima barreto|monteiro lobato|literatura|poema\w*|poesia|soneto\w*|eu lirico|escola literaria)\b/,
  ingles: /\b(ingles|english|vocabulary|false friends|phrasal verb\w*)\b/,
  espanhol: /\b(espanhol|espanol|heterosemantic\w*|falsos amigos)\b/,
  historia: /\b(colonia|colonial|capitania\w*|imperio|imperial|republica|vargas|era vargas|estado novo|ditadura|ditadura militar|ai-5|ai 5|golpe de 64|golpe de 1964|diretas ja|redemocratizacao|constituicao de 1988|escravidao|escravizad\w*|abolicao|lei aurea|quilombo\w*|palmares|revolucao|revolucoes|guerra|guerras|primeira guerra|segunda guerra|guerra fria|idade media|feudal\w*|feudalismo|iluminismo|absolutismo|mercantilismo|renascimento|reforma protestante|independencia|inconfidencia|tiradentes|canudos|contestado|revolta da vacina|revolta da chibata|cabanagem|balaiada|farroupilha|sabinada|coronelismo|cafe com leite|tenentismo|era jk|juscelino|getulio|dom pedro|nazismo|fascismo|holocausto|socialismo|capitalismo|comunismo|revolucao francesa|revolucao industrial|revolucao russa|grecia antiga|roma antiga|egito antigo|mesopotamia|historia)\b/,
  geografia: /\b(urbanizacao|metropole\w*|metropolizacao|favelizacao|clima\w*|climatologia|relevo|cartograf\w*|mapa\w*|projecao cartografica|globalizacao|geopolitic\w*|agropecuaria|agronegocio|reforma agraria|questao agraria|latifundio|populacao|demografi\w*|migracao|migracoes|exodo rural|hidrografia|bacia hidrografica|rio\w*|geografia|latitude|longitude|fuso\w*|fusos horarios|ilha de calor|inversao termica|chuva acida|efeito estufa|aquecimento global|desmatamento|queimada\w*|biomas?|amazonia|cerrado|caatinga|mata atlantica|pantanal|pampa|matopiba|industrializacao|fontes de energia|matriz energetica|hidreletrica\w*|petroleo|pre sal|placas tectonicas|terremoto\w*|vulcao|vulcoes|solo\w*|erosao|assoreamento|lixao|saneamento|ods|mercosul|brics|onu|otan|uniao europeia)\b/,
  filosofia: /\b(filosof\w*|socrates|socratic\w*|platao|platonic\w*|aristoteles|aristotelic\w*|descartes|cartesian\w*|kant\w*|hobbes|locke|rousseau|nietzsche|marx|maquiavel|hume|espinosa|spinoza|sartre|existencialismo|hannah arendt|foucault|habermas|bauman|etica|moral|epistemologia|metafisica|empirismo|racionalismo|contratualismo|contrato social|estado de natureza|mito da caverna|sofistas|pre socraticos|estoicismo|epicurismo|utilitarismo|iluminismo filosofico|imperativo categorico)\b/,
  sociologia: /\b(sociolog\w*|durkheim|weber|fato social|acao social|luta de classes|mais valia|alienacao|cultura|etnocentrismo|relativismo cultural|identidade|movimento\w* socia\w*|cidadania|direitos humanos|desigualdade|estratificacao|mobilidade social|industria cultural|escola de frankfurt|adorno|bourdieu|capital cultural|racismo estrutural|feminismo|genero e sexualidade|trabalho informal|uberizacao|fordismo|toyotismo|taylorismo|globalizacao cultural|consumismo|patrimonio cultural)\b/,
  redacao: /\b(redacao|redacoes|dissertativ\w*|dissertacao|proposta de intervencao|competencia [1-5]|competencias do enem|repertorio\w*|repertorio sociocultural|tese|introducao|desenvolvimento|conclusao|argumento\w*|texto motivador)\b/,
};

/** Adivinha a matéria de um texto já normalizado (sem acento, minúsculo). */
export function guessSubject(norm) {
  let best = null; let hits = 0;
  const text = String(norm);
  // Matéria dita pelo nome ("…no enem de biologia") vale mais que qualquer palavra do assunto.
  const named = text.match(/\b(biologia|quimica|fisica|matematica|literatura|historia|geografia|filosofia|sociologia|redacao)\b/g);
  if (named && new Set(named).size === 1) return named[0];
  // Pontua pelo tamanho do que bateu: expressão longa ("ilha de calor") é mais específica que palavra solta ("calor").
  for (const [id, re] of Object.entries(KEYWORDS)) {
    const score = (text.match(new RegExp(re.source, 'g')) || []).reduce((s, m) => s + m.length + 4, 0);
    if (score > hits) { best = id; hits = score; }
  }
  return best;
}
