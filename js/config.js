/* ANPD 2027 — Configurações iniciais (somente pedagógicas, sem dados pessoais).
   Estes valores são gravados UMA ÚNICA VEZ no primeiro uso. Depois disso o banco local é a fonte de verdade. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});

  const H = 3600;
  const GROUPS = [
    { id: 'CB', name: 'Conhecimentos básicos', short: 'Básicos', cssVar: '--c-cb' },
    { id: 'CE', name: 'Conhecimentos específicos', short: 'Específicos', cssVar: '--c-ce' },
    { id: 'DI', name: 'Discursivas', short: 'Discursivas', cssVar: '--c-di' },
    { id: 'SI', name: 'Simulados', short: 'Simulados', cssVar: '--c-si' }
  ];

  const PRIORITIES = ['Crítica', 'Muito alta', 'Alta', 'Média', 'Manutenção'];

  // bucket: teoria | questoes | revisao | pratica | discursiva | simulado | outros
  const ACTIVITY_TYPES = [
    { id: 'videoaula', label: 'Videoaula', bucket: 'teoria' },
    { id: 'pdf', label: 'Leitura de PDF', bucket: 'teoria' },
    { id: 'lei_seca', label: 'Lei seca', bucket: 'teoria' },
    { id: 'teoria', label: 'Teoria', bucket: 'teoria' },
    { id: 'questoes', label: 'Questões', bucket: 'questoes' },
    { id: 'revisao', label: 'Revisão', bucket: 'revisao' },
    { id: 'flashcards', label: 'Flashcards', bucket: 'revisao' },
    { id: 'exercicio', label: 'Exercício prático', bucket: 'pratica' },
    { id: 'programacao', label: 'Programação', bucket: 'pratica' },
    { id: 'discursiva', label: 'Discursiva', bucket: 'discursiva' },
    { id: 'reescrita', label: 'Reescrita', bucket: 'discursiva' },
    { id: 'simulado', label: 'Simulado', bucket: 'simulado' },
    { id: 'correcao', label: 'Correção', bucket: 'simulado' },
    { id: 'repertorio', label: 'Repertório', bucket: 'discursiva' },
    { id: 'outros', label: 'Outros', bucket: 'outros' }
  ];

  const BUCKETS = [
    { id: 'teoria', label: 'Teoria' },
    { id: 'questoes', label: 'Questões' },
    { id: 'revisao', label: 'Revisões' },
    { id: 'pratica', label: 'Prática' },
    { id: 'discursiva', label: 'Discursivas' },
    { id: 'simulado', label: 'Simulados' },
    { id: 'outros', label: 'Outros' }
  ];

  const TOPIC_STATUS = [
    { id: 'nao_iniciado', label: 'Não iniciado' },
    { id: 'andamento', label: 'Em andamento' },
    { id: 'teoria_ok', label: 'Teoria concluída' },
    { id: 'revisao', label: 'Em revisão' },
    { id: 'consolidado', label: 'Consolidado' }
  ];

  const DEFAULT_SETTINGS = {
    key: 'main',
    studentName: '',
    projectName: 'ANPD 2027',
    role: 'Especialista em Regulação de Proteção de Dados',
    specialty: 'Dados e Regulação',
    banca: 'CEBRASPE',
    startDate: '2026-12-21',
    endDate: '2027-04-17',
    examDate: '2027-04-18',
    globalGoalSec: 700 * H,
    weeklyGoalSec: 42 * H,
    dailyGoalSec: 6 * H,
    paceToleranceSec: 2 * H, // saldo entre -tol e +tol = dentro do planejamento
    paceLateSec: 6 * H, // déficit acima disso = atrasada
    soundOnFinish: true,
    timerDefaultMode: 'up',
    timerDefaultType: 'teoria',
    timerDefaultMinutes: 50,
    recoveryGapSec: 120,
    backupReminder: true,
    lastBackupAt: null,
    firstUseAt: null,
    activityTypes: ACTIVITY_TYPES.map((t) => ({ ...t, hidden: false }))
  };

  // id, nome, grupo, meta (h), prioridade, assuntos
  const S = (id, name, group, hours, priority, topics) => ({ id, name, group, hours, priority, topics });
  const SUBJECTS = [
    S('CB01', 'Língua Portuguesa', 'CB', 40, 'Alta', ['Interpretação de textos', 'Tipos e gêneros textuais', 'Ortografia', 'Coesão textual', 'Referenciação', 'Conectores', 'Tempos e modos verbais', 'Classes gramaticais', 'Morfossintaxe', 'Coordenação', 'Subordinação', 'Pontuação', 'Concordância', 'Regência', 'Crase', 'Colocação pronominal', 'Reescrita de textos', 'Significação das palavras', 'Redação oficial', 'Manual de Redação da Presidência da República']),
    S('CB02', 'Ética Pública', 'CB', 12, 'Manutenção', ['Decreto 1.171/1994', 'Fundamentos da ética pública', 'Interesse público', 'Dignidade e justiça', 'Responsabilidade profissional', 'Lei 8.112/1990', 'Deveres profissionais', 'Imparcialidade', 'Probidade', 'Diligência', 'Obediência hierárquica', 'Conflito de interesses', 'Lei 12.813/2013', 'Impedimento e suspeição', 'Lei 9.784/1999, artigos 18 a 21']),
    S('CB03', 'Direito Administrativo', 'CB', 35, 'Alta', ['Fontes do Direito Administrativo', 'Princípios expressos e implícitos', 'Regime jurídico-administrativo', 'Atos administrativos', 'Requisitos e atributos', 'Extinção dos atos administrativos', 'Decadência administrativa', 'Agentes públicos', 'Lei 8.112/1990', 'Poderes administrativos', 'Uso e abuso de poder', 'Organização administrativa', 'Administração direta e indireta', 'Autarquias', 'Fundações', 'Empresas públicas', 'Sociedades de economia mista', 'Controle da Administração', 'Improbidade administrativa', 'Lei 8.429/1992', 'Processo administrativo', 'Lei 9.784/1999', 'Delegação e avocação', 'Lei 9.986/2000', 'Dirigentes e quarentena']),
    S('CB04', 'Regulação e Agências Reguladoras', 'CB', 30, 'Muito alta', ['Papel regulador do Estado', 'Regulação econômica e social', 'Externalidades', 'Bens públicos e comuns', 'Assimetria informacional', 'Seleção adversa', 'Perigo moral', 'Falhas de mercado', 'Falhas de governo', 'Desregulação e rerregulação', 'Lei 13.848/2019', 'Governança regulatória', 'Agenda regulatória', 'Participação social', 'Controle social', 'Planejamento regulatório', 'Avaliação de resultados', 'Regulação responsiva', 'Agências reguladoras', 'Autonomia administrativa', 'Poder normativo', 'Transformação digital', 'Inteligência artificial na fiscalização', 'LINDB, artigos 20 a 30', 'Lei da Liberdade Econômica']),
    S('CB05', 'LGPD', 'CB', 18, 'Manutenção', ['Proteção de dados como direito fundamental', 'Conceitos fundamentais', 'Aplicação e não aplicação', 'Dados pessoais e sensíveis', 'Anonimização e pseudonimização', 'Princípios', 'Hipóteses legais', 'Direitos dos titulares', 'Agentes de tratamento', 'Responsabilidades', 'Encarregado', 'Segurança e boas práticas', 'Comunicação de incidentes', 'Transferência internacional', 'Fiscalização', 'Sanções', 'Poder Público']),
    S('CB06', 'ECA Digital', 'CB', 15, 'Alta', ['Lei 15.211/2025', 'Decreto 12.880/2026', 'Proteção integral', 'Melhor interesse', 'Direitos digitais', 'Tratamento de dados infantojuvenis', 'Acesso provável', 'Perfilamento', 'Caixas de recompensa', 'Lojas de aplicações', 'Privacidade por padrão', 'Gestão de riscos', 'Uso compulsivo', 'Aferição de idade', 'Supervisão parental', 'Jogos eletrônicos', 'Publicidade digital', 'Redes sociais', 'Remoção de conteúdo', 'Transparência', 'Governança e sanções']),
    S('CB07', 'Marco Civil e Plataformas Digitais', 'CB', 15, 'Alta', ['Marco Civil da Internet', 'Lei 12.965/2014', 'Decreto 12.975/2026', 'Decreto 12.976/2026', 'Competências da ANPD', 'Proteção de mulheres no ambiente digital', 'Responsabilidade dos provedores', 'Jurisprudência do STF', 'Transparência', 'Prestação de contas', 'Canais de denúncia', 'Riscos sistêmicos']),
    S('CB08', 'LAI e Decretos', 'CB', 10, 'Média', ['Lei 12.527/2011', 'Transparência ativa', 'Transparência passiva', 'Pedidos de acesso', 'Recursos', 'Classificação de informações', 'Informações pessoais', 'Responsabilidades', 'Decreto 7.724/2012', 'Decreto 7.845/2012']),
    S('CB09', 'ANPD, Resoluções e Regimento Interno', 'CB', 15, 'Muito alta', ['Competências da ANPD', 'Estrutura institucional', 'Atuação regulatória', 'Atuação fiscalizatória', 'Proteção infantojuvenil', 'Obrigações das plataformas', 'Resolução 18/2024', 'Resolução 36/2026', 'Encarregado', 'Regimento interno', 'Fiscalização e sanções', 'Incidentes de segurança', 'Transferência internacional']),
    S('CE01', 'Estatística Descritiva', 'CE', 30, 'Muito alta', ['População e amostra', 'Tipos de variáveis', 'Distribuição de frequência', 'Média', 'Mediana', 'Moda', 'Quartis', 'Percentis', 'Amplitude', 'Variância', 'Desvio padrão', 'Coeficiente de variação', 'Visualização de dados', 'Boxplot', 'Outliers', 'Comparação de grupos', 'Identificação de padrões e anomalias']),
    S('CE02', 'Probabilidade e Inferência Estatística', 'CE', 45, 'Crítica', ['Espaço amostral', 'Eventos', 'Probabilidade condicional', 'Independência', 'Distribuições de probabilidade', 'Amostragem', 'Estimação', 'Intervalos de confiança', 'Testes de hipóteses', 'Erros de inferência', 'Significância estatística', 'Relevância prática']),
    S('CE03', 'Regressão, Correlação e ANOVA', 'CE', 25, 'Crítica', ['Correlação', 'Regressão', 'Análise de variância', 'Pressupostos', 'Tamanho de efeito', 'Associação', 'Predição', 'Causalidade', 'Representatividade', 'Interpretação de resultados']),
    S('CE04', 'Python', 'CE', 55, 'Crítica', ['Tipos de dados', 'Variáveis', 'Operadores', 'Listas', 'Tuplas', 'Dicionários', 'Conjuntos', 'Condicionais', 'Laços de repetição', 'Funções', 'Módulos', 'Arquivos', 'Exceções', 'Leitura de código', 'Depuração', 'Testes', 'Reprodutibilidade']),
    S('CE05', 'Preparação e Tratamento de Dados', 'CE', 20, 'Alta', ['Valores ausentes', 'Inconsistências', 'Duplicações', 'Outliers', 'Desbalanceamento', 'Transformação', 'Codificação', 'Normalização', 'Padronização', 'Engenharia de atributos', 'Seleção de atributos', 'Data leakage']),
    S('CE06', 'Machine Learning', 'CE', 45, 'Crítica', ['Aprendizado supervisionado', 'Aprendizado não supervisionado', 'Aprendizado semi-supervisionado', 'Aprendizado por reforço', 'Classificação', 'Regressão', 'Clusterização', 'Redução de dimensionalidade', 'Detecção de anomalias', 'Regularização', 'Ensembles', 'Overfitting', 'Underfitting', 'Treino, validação e teste', 'Validação cruzada', 'Validação temporal', 'Viés e variância', 'Generalização', 'Precisão', 'Sensibilidade', 'Especificidade', 'Calibração', 'Métricas de regressão', 'Falsos positivos e falsos negativos', 'Discriminação', 'Explicabilidade', 'Interpretabilidade']),
    S('CE07', 'Redes Neurais e Deep Learning', 'CE', 20, 'Alta', ['Perceptron', 'Redes multicamadas', 'Funções de ativação', 'Funções de perda', 'Otimização', 'Retropropagação', 'Regularização', 'Redes convolucionais', 'Redes recorrentes', 'Transformers', 'Transfer learning', 'Ajuste de modelos']),
    S('CE08', 'IA Generativa, LLMs e Agentes', 'CE', 20, 'Alta', ['Processamento de linguagem natural', 'Classificação de textos', 'Embeddings', 'Similaridade semântica', 'Modelos de linguagem', 'LLMs', 'Prompts', 'RAG', 'Fine-tuning', 'Avaliação de respostas', 'Alucinações', 'Agentes de IA', 'Integração com ferramentas', 'Autorização', 'Rastreabilidade', 'Supervisão humana', 'Segurança de agentes', 'Limites de autonomia']),
    S('CE09', 'SQL e Bancos de Dados', 'CE', 30, 'Muito alta', ['Bancos relacionais', 'Tabelas', 'Metadados', 'Views', 'Índices', 'Chaves', 'Relacionamentos', 'Modelagem relacional', 'SELECT', 'WHERE', 'ORDER BY', 'DISTINCT', 'JOIN', 'GROUP BY', 'HAVING', 'Funções de agregação', 'Subconsultas', 'Planilhas']),
    S('CE10', 'Ciência de Dados, BI e Big Data', 'CE', 25, 'Muito alta', ['Dados estruturados e não estruturados', 'Dados abertos', 'Coleta e armazenamento', 'Integração de dados', 'CRISP-DM', 'Mineração de dados', 'Regras de associação', 'Big Data', 'Business Intelligence', 'Engenharia de dados', 'Data Warehouse', 'Data Mart', 'Data Lake', 'Data Mesh', 'Modelagem dimensional', 'Modelagem multidimensional', 'Qualidade de dados', 'Visualização', 'Dashboards', 'Geoprocessamento', 'Governança de dados', 'Conectores']),
    S('CE11', 'Economia', 'CE', 30, 'Muito alta', ['Escassez', 'Eficiência produtiva', 'Eficiência alocativa', 'Curva de possibilidades de produção', 'Custo de oportunidade', 'Concorrência', 'Monopólio', 'Oligopólio', 'Poder de mercado', 'Falhas de mercado', 'Bens públicos e privados', 'Externalidades', 'Assimetria de informação', 'Economia do setor público', 'Funções do governo', 'Estabilização econômica', 'Desenvolvimento econômico', 'Estado regulador']),
    S('CE12', 'Regulação Econômica e Aplicada', 'CE', 25, 'Muito alta', ['Teoria econômica da regulação', 'Teoria da captura', 'Teoria do agente-principal', 'Modelos regulatórios', 'Formação de preços', 'Concorrência imperfeita', 'Regulamentação e desregulamentação', 'Governança regulatória', 'Fiscalização responsiva', 'Regulação por incentivos', 'Regulação para competição', 'Sandbox regulatório', 'Agenda regulatória', 'AIR', 'ARR', 'Decreto 10.411/2020']),
    S('DI01', 'Redação de Conhecimentos Básicos', 'DI', 25, 'Muito alta', ['Planejamento textual', 'Introdução', 'Desenvolvimento', 'Conclusão', 'Fundamentação jurídica', 'Argumentação', 'Redação de até 20 linhas', 'Simulação cronometrada']),
    S('DI02', 'Discursiva Técnica', 'DI', 30, 'Crítica', ['Situação-problema', 'Diagnóstico técnico', 'Fundamentação', 'Interpretação de dados', 'Proposta de solução', 'Conclusão técnica', 'Resposta de até 20 linhas']),
    S('DI03', 'Correção, Reescrita e Repertório', 'DI', 15, 'Alta', ['Correção gramatical', 'Coesão', 'Clareza', 'Precisão técnica', 'Reescrita', 'Notas técnicas', 'Casos concretos', 'Repertório argumentativo']),
    S('SI01', 'Simulados Integrados', 'SI', 45, 'Crítica', ['Simulado diagnóstico', 'Simulado parcial', 'Simulado completo', 'Prova objetiva', 'Prova discursiva', 'Simulação de cinco horas']),
    S('SI02', 'Correção e Caderno de Erros', 'SI', 25, 'Crítica', ['Correção de simulados', 'Revisão dos erros', 'Classificação das dificuldades', 'Erros de interpretação', 'Erros conceituais', 'Erros de atenção', 'Revisão de questões com dúvida', 'Flashcards dos erros'])
  ];

  const PHASES = [
    { id: 'F1', number: 1, name: 'Construção da base técnica', start: '2026-12-21', end: '2027-01-17', goalH: 168, groups: { CB: 46, CE: 102, DI: 14, SI: 6 } },
    { id: 'F2', number: 2, name: 'Expansão e aprofundamento', start: '2027-01-18', end: '2027-02-21', goalH: 210, groups: { CB: 57, CE: 119, DI: 20, SI: 14 } },
    { id: 'F3', number: 3, name: 'Consolidação e desempenho', start: '2027-02-22', end: '2027-03-28', goalH: 210, groups: { CB: 57, CE: 105, DI: 22, SI: 26 } },
    { id: 'F4', number: 4, name: 'Reta final', start: '2027-03-29', end: '2027-04-17', goalH: 112, groups: { CB: 30, CE: 44, DI: 14, SI: 24 } }
  ];

  // Metas diárias em minutos (semana 1 e última semana são especiais).
  const SPECIAL_DAY_MIN = {
    '2026-12-21': 390, '2026-12-22': 390, '2026-12-23': 390, '2026-12-24': 300, '2026-12-25': 120, '2026-12-26': 450, '2026-12-27': 480,
    '2027-04-12': 360, '2027-04-13': 360, '2027-04-14': 300, '2027-04-15': 300, '2027-04-16': 240, '2027-04-17': 120
  };
  const DEFAULT_DAY_MIN = 360;

  // Metas das 17 semanas (início, fim, horas). A última semana termina no sábado 17/04.
  const WEEKS = [];
  (function () {
    const start0 = Date.UTC(2026, 11, 21);
    const f = (t) => new Date(t).toISOString().slice(0, 10);
    for (let i = 0; i < 17; i++) {
      const s = start0 + i * 7 * 86400000;
      WEEKS.push({ number: i + 1, start: f(s), end: i === 16 ? '2027-04-17' : f(s + 6 * 86400000), goalH: i === 16 ? 28 : 42 });
    }
  })();

  // Cronograma da Semana 1: DATA | ID | MINUTOS | ASSUNTO
  const WEEK1_SCHEDULE = `
2026-12-21 | CE01 | 90 | População, amostra, parâmetros e tipos de variáveis
2026-12-21 | CE04 | 60 | Diagnóstico de Python, tipos, variáveis, operadores e conversões
2026-12-21 | CB03 | 60 | Revisão dos oito erros recentes e dispositivos relacionados
2026-12-21 | CB02 | 45 | Continuação do curso de Ética do Estratégia
2026-12-21 | CB01 | 45 | Regência, crase e pronomes relativos
2026-12-21 | CE06 | 60 | Aprendizado supervisionado, não supervisionado e por reforço
2026-12-21 | DI01 | 30 | Proteção de dados como direito fundamental
2026-12-22 | CE01 | 90 | Média, média ponderada, mediana e moda
2026-12-22 | CE04 | 60 | Listas, tuplas, conjuntos e dicionários
2026-12-22 | CE09 | 60 | Bancos relacionais, tabelas, chaves e relacionamentos
2026-12-22 | CB04 | 60 | Falhas de mercado, externalidades, bens públicos e assimetria
2026-12-22 | CB05 | 45 | Revisão dos artigos 7, 11, 12 e 14 da LGPD
2026-12-22 | CB02 | 45 | Decreto 1.171/1994 e exercícios
2026-12-22 | DI03 | 30 | Correção e reescrita da redação anterior
2026-12-23 | CE01 | 90 | Amplitude, variância, desvio padrão e coeficiente de variação
2026-12-23 | CE04 | 60 | Condicionais e estruturas de repetição
2026-12-23 | CE06 | 60 | Classificação, regressão e agrupamento
2026-12-23 | CB03 | 60 | Lei 8.112/1990, provimento, nomeação e posse
2026-12-23 | CB01 | 45 | Partícula SE, sujeito paciente e predicação verbal
2026-12-23 | CB07 | 45 | Responsabilidade de provedores e novidades do edital
2026-12-23 | DI02 | 30 | Classificação e regressão em contexto regulatório
2026-12-24 | CE01 | 60 | Quartis, percentis, boxplot e outliers
2026-12-24 | CE09 | 60 | SELECT, FROM, WHERE, ORDER BY e DISTINCT
2026-12-24 | CE11 | 60 | Escassez, custo de oportunidade e eficiência
2026-12-24 | CB02 | 45 | Conflito de interesses e Lei 12.813/2013
2026-12-24 | CB06 | 45 | Aferição de idade, supervisão parental e configurações padrão
2026-12-24 | DI03 | 30 | Correção da discursiva técnica
2026-12-25 | CE01 | 30 | Revisão das medidas de posição e dispersão
2026-12-25 | CE04 | 30 | Leitura e interpretação de pequenos códigos
2026-12-25 | CB05 | 30 | Flashcards e revisão de erros
2026-12-25 | CB01 | 30 | Crase, regência e porquês
2026-12-26 | CE02 | 90 | Espaço amostral, eventos, união e interseção
2026-12-26 | CE04 | 90 | Funções, argumentos, retorno e escopo
2026-12-26 | CE06 | 60 | Treino, validação, teste e overfitting
2026-12-26 | CE10 | 60 | Dados estruturados, não estruturados e CRISP-DM
2026-12-26 | CB09 | 60 | Resolução ANPD 18/2024 e encarregado
2026-12-26 | CB08 | 60 | Decreto 7.724/2012 e procedimentos
2026-12-26 | DI01 | 30 | Transparência e proteção de dados no Poder Público
2026-12-27 | SI01 | 120 | Simulado diagnóstico integrado
2026-12-27 | SI02 | 90 | Correção, classificação de erros e pontos fracos
2026-12-27 | CE01 | 60 | Exercícios sobre dificuldades da semana
2026-12-27 | CE09 | 60 | Agregação, GROUP BY e HAVING
2026-12-27 | CE12 | 60 | Teoria da captura e teoria do agente-principal
2026-12-27 | CE08 | 60 | LLMs, embeddings, RAG e alucinações
2026-12-27 | DI03 | 30 | Revisão do texto produzido no sábado
`.trim();

  A.config = {
    APP_VERSION: '1.0.0',
    DB_NAME: 'anpd2027_study_dashboard_v1',
    DB_VERSION: 1,
    BACKUP_FORMAT: 'anpd-study-backup',
    BACKUP_FORMAT_VERSION: 1,
    GROUPS, PRIORITIES, ACTIVITY_TYPES, BUCKETS, TOPIC_STATUS,
    DEFAULT_SETTINGS, SUBJECTS, PHASES, SPECIAL_DAY_MIN, DEFAULT_DAY_MIN, WEEKS, WEEK1_SCHEDULE
  };
})();
