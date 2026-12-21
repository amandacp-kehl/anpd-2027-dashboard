# ANPD 2027 — Study Dashboard

Painel pessoal de estudos para a preparação do concurso da **ANPD** (CEBRASPE): cronômetro confiável, cronograma semanal, metas de 700 horas líquidas, histórico, relatórios, desempenho em questões/redações e relatório pronto para colar no ChatGPT.

> **Privacidade em primeiro lugar.** Tudo é salvo **somente no navegador** (IndexedDB + localStorage). Não há servidor, login, análise de uso, CDN, nem envio de dados. O repositório contém apenas o código e as metas iniciais — **nenhum registro de estudo**.

- Período: 21/12/2026 a 17/04/2027 (118 dias de estudo) · Prova: 18/04/2027
- Meta global: 700 h líquidas (CB 190 h · CE 370 h · DI 70 h · SI 70 h)
- Fuso: America/Sao_Paulo · interface em pt-BR

## Tecnologia

HTML5 + CSS3 + JavaScript puro (sem frameworks, sem build, sem dependências em tempo de execução). Gráficos em SVG escritos à mão. Funciona abrindo `index.html` ou publicado como site estático (GitHub Pages).

## Estrutura

```
index.html          casca da aplicação
css/styles.css      temas claro/escuro e layout responsivo
js/config.js        metas, disciplinas, fases, semanas, cronograma da semana 1
js/util.js          datas (UTC−3), formatação, CSV, ícones
js/database.js      IndexedDB, migrações, semeadura, backup/snapshots
js/calc.js          métricas, ritmo, projeções, desempenho
js/timer.js         cronômetro baseado em timestamps (recuperação, aba única)
js/ui.js            modais, toasts, menus, componentes
js/charts.js        gráficos SVG
js/timerui.js       telas do cronômetro, modo foco, atalhos
js/schedule.js      cronograma semanal, metas diárias, redistribuição
js/dashboard.js     visão geral e "Hoje"
js/history.js       histórico, edição, lixeira, tempo manual
js/subjects.js      disciplinas e assuntos
js/chatgpt.js       relatório para o ChatGPT (copiar/TXT/CSV)
js/reports.js       relatórios e gráficos
js/performance.js   questões (nota líquida CEBRASPE) e redações
js/importexport.js  importar cronograma, backup/restauração, CSV
js/settings.js      configurações
js/app.js           rotas, tema, inicialização
tests/e2e.js        testes de aceitação (apenas desenvolvimento)
```

## Como usar

1. **Cronômetro** — *Iniciar estudo* (ou ▶ em uma atividade de *Hoje*/*Cronograma*). O tempo é calculado por horários reais (`Date.now`) e salvo a cada alteração: atualizar a página, fechar a aba ou suspender o computador **não perde horas**. Se houver uma lacuna longa, aparece um diálogo para continuar, descartar o período ausente, corrigir ou finalizar no último momento conhecido. Só existe **um** cronômetro ativo (inclusive entre abas). Sessões que cruzam a meia-noite são divididas entre os dois dias. Atalhos: `Espaço` pausa/retoma, `Ctrl+Enter` finaliza (não funcionam dentro de campos de texto).
2. **Tempo manual** — *Adicionar tempo manualmente* (validações: sem data futura, duração > 0, ≤ 24 h).
3. **Metas** — metas diárias/semanais editáveis em *Cronograma*; *Redistribuir saldo* mostra uma prévia proporcional antes de aplicar. Metas por disciplina e fases em *Configurações*.
4. **Importar cronograma semanal** — *Cronograma → Importar cronograma*. Formato, uma atividade por linha:

   ```
   DATA | ID_DA_DISCIPLINA | MINUTOS | ASSUNTO
   2026-12-28 | CE04 | 90 | Funções e tratamento de exceções
   28/12/2026 | CB01 | 60 | Concordância verbal
   ```
   Também aceita CSV e JSON. Há prévia com erros/avisos/duplicatas, modo *acrescentar* ou *substituir atividades planejadas* (sessões estudadas **nunca** são apagadas). O botão *IDs das disciplinas* lista os códigos.
5. **Relatório para o ChatGPT** — botão na Visão geral/Relatórios: diário, semanal, acumulado ou período; copiar, baixar TXT ou CSV.
6. **Questões e redações** — *Desempenho*: nota líquida CEBRASPE (certo +1, errado −1, branco 0), acertos/erros com segurança ou dúvida.

## Backup e restauração (importante!)

Os dados vivem no navegador; limpar dados do site, trocar de navegador/computador ou usar janela anônima **não leva os dados junto**. Faça backup regularmente:

- **Fazer backup** (barra lateral) baixa um `.json` completo. Guarde em local seguro (nuvem pessoal, pendrive). **Nunca o suba ao GitHub.**
- **Configurações → Restaurar backup**: valida o arquivo, mostra o conteúdo e permite *mesclar* (por ID) ou *substituir*. Antes de qualquer restauração destrutiva é criado um snapshot automático (últimos 6).
- Há aviso de lembrete de backup e pedido de armazenamento persistente ao navegador.

> `localhost`/`file://` e o endereço do GitHub Pages são **origens diferentes**, com bancos separados. Use um só como oficial (recomendado: o endereço do Pages) e transfira dados por backup, se necessário.

## Rodar localmente

Não é preciso Node. Abra `index.html` no navegador ou sirva a pasta:

```bash
python3 -m http.server 8765
```

e acesse `http://localhost:8765/`.

## Testes (opcional, desenvolvimento)

`tests/e2e.js` usa Playwright com relógio simulado e contextos de navegador isolados (apenas dados de teste fictícios):

```bash
python3 -m http.server 8765 &
node tests/e2e.js
```

## Atualizar o app

Edite os arquivos, faça commit e `git push` na `main`. O GitHub Pages republica automaticamente. Os dados do navegador são preservados; mudanças de estrutura de banco usam migrações incrementais (`dataVersion`) que nunca apagam dados.

## Publicação (Cloudflare Pages ou GitHub Pages)

É um site 100% estático, sem build. No **Cloudflare Pages** (funciona com repositório privado): *Workers & Pages → Create → Pages → Connect to Git*, branch de produção `main`, **build command vazio** e **output directory `/`**. Cada `git push` na `main` republica automaticamente. No GitHub Pages (exige repositório público no plano gratuito): *Settings → Pages → Deploy from a branch → `main` / `(root)`*. O arquivo `.nojekyll` desativa o Jekyll. Todos os caminhos são relativos, então funciona em subpasta.

## Limitações

- Dados somente locais (sem sincronização entre dispositivos); use backup.
- Sem PWA/offline por service worker (decisão para evitar versões antigas em cache).
- Limite de armazenamento do navegador (muito acima do necessário para este uso).
- Gráficos e relatórios dependem apenas das sessões registradas — nada é inventado.

## Licença

Uso pessoal.
