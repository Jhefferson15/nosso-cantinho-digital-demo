# Registro de Alterações (Changelog)

Todas as mudanças relevantes da versão pública de demonstração do **Nosso Cantinho Digital** estão documentadas neste arquivo.

## [Unreleased] - Identidade Editorial "Caderno de Atelie", Icones pen-24, Humor/Gratidao, Endurecimento Pre-Commit e PWA v16

### Corrigido e Reestruturado (Auditoria UI/UX HIG & MD3 + Sistema Editorial + Pendencia P5)
- **Sistema de Ícones `pen-24`, Fontes Locais e Texturas (`icons.js`, `scripts/build-icons.js`, `fonts.css`, `tokens.css`, `assets/fonts/`, `assets/img/textura/`, `assets/img/doodles/`):** novo sistema de traço único em 3 camadas (`wash` / tinta / acento terracota) com 97 SVGs monocromáticos gerados localmente (incluindo `mood-1` a `mood-4` e `mood-none`), tipografia SIL OFL local em WOFF2 (`Fraunces` e `Caveat` com `size-adjust`), terceira cor mostarda de lápis, granulado leve em SVG, bordas e sombras tintadas de papel e marca lateral washi no desktop.
- **Capa do Mês, Humor do Mês, Gratidão de Hoje, Login e Vinhetas de Estado Vazio (`bujo-logic.js`, `bujo-service.js`, `demo-seed.js`, `dashboard.*`, `login.*`, `art.js`, `ui-shared.js`, `log.css`, `habits.css`, `journal.css`):** capa pontilhada do mês no Resumo (pontos de 1..31, estatísticas e nota adesiva), cards de leitura **Humor do mês** e **Gratidão de hoje** com edição separada em diálogos/sheets (`#mood-modal`, `#gratitude-modal`), seed de 14 dias e ações `Desfazer`, compatibilidade retroativa no storage/backup para dados sem `moods`/`gratitude`, anel à caneta no dia de hoje, glifos `bullet-*` originais nos registros, tela de entrada no estilo capa de caderno com composição "mesa para dois" e 11 vinhetas ilustradas para estados vazios e erro 404 (incluindo `empty-gratitude`).
- **Shell, Navegação e Status Discreto (`index.html`, `navigation.js`, `router.js`, `pwa-ui.js`, `pwa-ui-logic.js`):** ordem unificada de rotas nos 3 breakpoints, grupo **Memórias** na sidebar, top app bar contextual com ícone da seção atual (sem ícone de marca duplicado no mobile) e FAB único mobile, painel unificado `#demo-panel`, remoção das pílulas de status sempre visíveis em favor de status discreto no rodapé e banner `#pwa-exception-banner` apenas para exceções (offline/erro).
- **Início, Quick-Add, Momentos e Galeria (`home.*`, `quick-add.js`, `momentos.html`, `gallery-view.js`, `media-viewer.js`, `gallery.js`):** substituição do hero/bento por painel operacional de Hoje interativo, modal rápido compartilhado de registro, remoção dos cartões swipe Pular/Curtir e introdução do visualizador de mídia compartilhado (`#media-viewer`).
- **Planos, Diário, Galeria, Áudios, Integrações e Login:** resumo em linha única e menu único por item em Planos; 6 abas roláveis contínuas no Diário com gráficos dobrados dentro de Hábitos e Finanças, faixa semanal mobile em Registros/Hábitos e superfície única em Futuro; listas enxutas em Áudios e Integrações (`#/integrations` e `#/integracoes`) e acesso único em Login (`#/login`).
- **Service Worker (`v16`), Endurecimento Pré-Commit e Suíte de Testes (`135 testes / 24 suítes`):**
  - **Persistência e Momentos (`storage-repository.js`, `app-repositories.js`, `moments-logic.js`, `moments-service.js`, `moments/modal.js`, `sanitize-logic.js`):** recuperação não destrutiva que nunca sobrescreve dados ilegíveis ou acima do limite com o seed (quarentena `<chave>.recuperado.<timestamp>` na primeira gravação explícita), alinhamento de limites na leitura e na gravação (`3,5 MB`, profundidade `20` e `20.000` nós), validação de quantidade/total em Momentos (`50` itens / `3 MB`), ajuste de data URL base64 (`2.100 KB`) e regressões `REG-19`/`REG-20`.
  - **Service Worker `v16` (`pwa-cache-logic.js`, `sw.js`):** isolamento do precache no bucket próprio `ncd-precache-v16` (protegido contra poda por navegação) e separação de `navigation` (`ncd-shell-v16`) e `code` (`ncd-code-v16`), com teste com cache pré-populado.
  - **Tiras semanais mobile em 360px (`layout.css`, `log.css`, `habits.css`):** ajuste de espaçamento horizontal e remoção de `gap` nas tiras de Registros e Hábitos para garantir alvos `>= 48px` sem overflow horizontal (`REG-21`).
  - **Procedência, Segurança e Governança (`assets/ATTRIBUTION.md`, `.github/CODEOWNERS`, `.github/workflows/`, `.gitignore`, `scripts/serve.js`, `tests/`):** documentação de procedência e licenças dos assets, atualização de `CODEOWNERS` para `@Jhefferson15`, remoção de literais/nomes de antiga credencial fixa nos testes, bloqueio de segmentos ocultos e escape por symlinks via `realpathSync` em `serve.js`, ampliação do `.gitignore` (mantendo `!.env.example`), `timeout-minutes` nos workflows, permissão `pull-requests: write` no job de Dependency Review, `offline.html` e input via `env` no `release.yml`.

## [1.4.0] - Redesign Fases 1-7, Correcoes de Navegador e PWA Empresarial

### Adicionado
- **Sistema de Design e Redesign Completo (Fases 1 a 7):**
  - Tokens semânticos claro/escuro em `src/css/base/tokens.css`, componentes compartilhados (`src/css/components/components.css`), diálogos e bottom sheets mobile (`src/css/components/dialog.css`) e atualização das metas `color-scheme` e `theme-color`.
  - Navegação responsiva unificada (`src/js/router/navigation.js`, `src/css/components/navigation.css`): barra inferior mobile com sheet `#nav-more-sheet`, trilho lateral tablet (`88px`) e sidebar desktop (`248px`) com painel de demonstração adaptado.
  - Ícones vetoriais SVG locais (`src/js/components/icons.js`), painel inicial com métricas vivas do `appState` (`src/js/components/home.js`) e gráficos financeiros agrupados locais em SVG com legenda, eixo Y e tabela expansível em `src/js/bujo/graph.js`.
- **Estratégias de cache por tipo de recurso (`src/js/core/pwa-cache-logic.js` e `sw.js`, versão `v12`):** particionamento em buckets (`ncd-shell-v12`, `ncd-pages-v12`, `ncd-assets-v12`, `ncd-runtime-v12`) com Network-First com timeout para navegação/dados, Stale-While-Revalidate para fragmentos HTML e código, Cache-First com limite de entradas para mídia local e Network-Only para origens externas.
- **Fallback offline completo (`offline.html`, `src/js/offline-page.js` e fallbacks no `sw.js`):** página dedicada para navegação offline sem cache, fragmento estruturado para rotas parciais (`X-Offline-Fallback: 1`), placeholder vetorial SVG para mídia e resposta JSON offline padronizada.
- **Prompt de atualização e instalação PWA (`src/js/services/sw-register.js`, `src/js/services/pwa-manager.js`, `src/js/core/pwa-ui-logic.js`, `src/js/components/pwa-ui.js`):** remoção de `skipWaiting()` automático no `install`, fluxo controlado por confirmação (`SKIP_WAITING` + `controllerchange`), captura de `beforeinstallprompt`/`appinstalled` e detecção de modo `standalone`.
- **Fila de sincronização local e indicadores de conectividade (`src/js/core/sync-queue-logic.js`, `src/js/services/sync-queue-service.js`, `src/css/components/pwa.css`):** persistência local de mutações offline em `nossoSyncQueue` via hook `onPersistedMutation()` em `app-store.js`, replay FIFO em reconexão e via Background Sync (`ncd-sync-queue`), barra global de conectividade/fila e modal acessível de diagnóstico.
- **Ícones UI locais (`assets/icons/ui/*.svg`, `src/css/base/icons.css`) e vitrine estática (`docs/showcase/`):** 40 ícones vetoriais SVG locais e página estática de apresentação em `docs/showcase/`.
- **Testes automatizados (`tests/pwa-enterprise.test.js`, `tests/showcase.test.js` e `REG-11` a `REG-17` em `tests/regression.test.js`):** cobertura da lógica de cache, handlers do `sw.js`, `offline-page.js`, fila de sincronização, ciclo de atualização/instalação, indicadores/modal PWA, vitrine estática e regressões do redesign.

### Melhorado
- **Imagens editoriais em WebP para Momentos e Galeria (`assets/img/momentos/*.webp`, `assets/img/galeria/*.webp`, `scripts/serve.js`, `sw.js` `v12`):** substituição das 8 ilustrações SVG de modelo por 8 imagens raster em formato WebP otimizadas (< 200 KB cada), atualização do precache do Service Worker para `v12`, inclusão do MIME `image/webp` no servidor local e atualização de `alt`, legendas e vitrine estática.
- **Eliminação completa de CDNs externas e suporte HTTP Range (`index.html`, `scripts/serve.js`, `scripts/audit-dependencies.js`, `src/js/bujo/graph.js`, `ARCHITECTURE.md`, `SECURITY.md`, `docs/THREAT-MODEL.md`):** remoção de Google Fonts, Font Awesome e Frappe Charts (`ALLOWED_EXTERNAL_URLS = []`, CSP `'self'`), correção do skip link e modal de Momentos, e suporte a `HEAD`, `Content-Length`, `Accept-Ranges` e `Range` (`206`/`416`) no servidor estático local.

## [1.3.0] - Integracoes Perifericas de Repositorio (Pre-Publicacao)

### Adicionado
- **GitHub Actions completo (`.github/workflows/`):**
  - `ci.yml`: matriz Node.js (`20`, `22`, `24`) executando `npm run lint`, `npm test`, `npm run test:coverage`, `npm run audit:deps`, upload de artefato LCOV e validacao de sintaxe YAML/JSON e finais de linha LF.
  - `codeql.yml`: analise estatica CodeQL para `javascript-typescript` com consultas `security-extended,security-and-quality` e `build-mode: none`.
  - `dependency-review.yml`: revisao de dependencias em PRs (`actions/dependency-review-action@v4`) combinada a auditoria nativa local (`scripts/audit-dependencies.js`).
  - `release.yml`: workflow exclusivamente manual (`workflow_dispatch`) em modo dry-run com permissao `contents: read` e publicacao automatica explicitamente desabilitada (`AUTO_PUBLISH_ENABLED: "false"`).
- **Automacao, governanca e comunidade:** `.github/dependabot.yml`, `.github/ISSUE_TEMPLATE/{config,bug_report,feature_request,a11y_docs}.yml`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, `.github/labels.json`, `.github/LABELS.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.editorconfig` e `.gitattributes`.
- **Auditoria local e testes de integridade:** `scripts/audit-dependencies.js` (`npm run audit:deps`), validacao de todos os JSONs em `scripts/lint.js` e suíte `tests/repo-integrations.test.js`.

## [1.2.0] - Qualidade de Testes Empresarial e Cobertura Nativa

### Adicionado
- **Testes de fluxos críticos de interface (`tests/critical-ui-flows.test.js`):** cobertura determinística sem rede para `modal-a11y.js`, `feedback.js`, `router.js`, `journal.js`, `tabs.js`, `bujo/graph.js` (incluindo proteção contra DOM Clobbering e fallback offline), `plans.js`, `moments/modal.js`, `gallery.js`, `audio.js` e `login.js`.
- **Suíte de regressão (`tests/regression.test.js`):** casos dedicados (`REG-01` a `REG-10`) garantindo prevenção contínua para bugs já corrigidos (sanitização de tags void/self-closing e `<textarea>`, ofuscação dupla de URLs, DOM Clobbering em `form.reset` e descritores nativos, Reverse Tabnabbing, Prototype Pollution, colisão de IDs/profundidade JSON, rollback em `QuotaExceededError`, sincronização de subtarefas, deriva IEEE-754 e IDs monotônicos).
- **Testes de propriedade e fuzzing determinístico (`tests/property-and-fuzz.test.js`):** invariantes algébricas e fuzzing com PRNG com semente fixa para funções puras (`bujo-logic`, `plans-logic`, `moments-logic`, `sanitize-logic`, `json-security`, `route-utils`, `a11y-logic`, `ui-feedback-logic`, `errors`, `store`) e importação JSON.
- **Relatório de cobertura nativo e metas documentadas (`scripts/coverage.js`, `docs/TESTING.md`, `npm run test:coverage`):** geração nativa de relatório LCOV (`coverage/lcov.info`) e validação automática de metas mínimas por camada (Núcleo Crítico: >= 95% linhas, >= 88% branches, >= 95% funções; Escopo Global Exercitado: >= 82% linhas, >= 80% branches, >= 80% funções), integrada ao workflow `.github/workflows/ci.yml`.

### Melhorado
- **Blindagem de funções puras e estado (`src/js/core/`, `src/js/services/app-store.js`):** validação de chaves seguras (`isSafeKey`) em todas as mutações de `bujo-logic.js`, guardas contra arrays/objetos malformados em `plans-logic.js`, conversão segura de objetos sem protótipo em `errors.js` (`safeErrorToString`) e tratamento explícito de `AppError` retornado por `store.dispatch` em `app-store.js`.
- **Ampliação de cobertura nas suítes existentes:** cobertura completa de `bujoReducer`, `plansReducer`, `momentsReducer`, `appReducer`, `bujo-service.js`, `plans-service.js`, `MomentsService`, `storage-repository.js`, `app-repositories.js`, `sw-register.js`, `ui-shared.js`, `lifecycle.js` e `logger.js`.

## [1.1.0] - Endurecimento de Segurança e Modelagem de Ameaças

### Adicionado
- **Content Security Policy (CSP) e cabeçalhos HTTP:** declaração restritiva em `index.html` sem `'unsafe-inline'` e `'unsafe-eval'`, `<meta name="referrer" content="no-referrer">`, pinagem de CDNs e cabeçalhos de segurança em `scripts/serve.js` (`Content-Security-Policy` com `frame-ancestors 'none'`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`).
- **Módulo de segurança JSON (`src/js/core/json-security.js`):** `parseJsonSafe()`, medição lexical de profundidade em `O(N)` antes de `JSON.parse`, limites de tamanho/nós e bloqueio de chaves de Prototype Pollution (`__proto__`, `constructor`, `prototype`).
- **Documentação de segurança:** `SECURITY.md` e `docs/THREAT-MODEL.md` com fronteiras de confiança, matriz de ameaças e riscos residuais.
- **Testes de segurança e importação maliciosa:** cobertura para CSP, proteção contra DOM Clobbering, Prototype Pollution, `rel="noopener noreferrer"` em links externos e limites/tipos na importação JSON.

### Melhorado
- **Sanitização e proteção contra DOM Clobbering:** remoção do atributo `name`, validação de IDs reservados (`isSafeDomId()`), leitura via descritores nativos de protótipo DOM em `dom-helpers.js`, `safeResetForm()`, guarda em `globalThis.frappe` no módulo de gráficos e remoção de interpolação em seletores CSS (`plans.js`, `tabs.js`, `log.js`).
- **Sanitização de URLs e links externos:** bloqueio de credenciais em URLs HTTP/HTTPS, controles C0/C1 e invisíveis, limites de comprimento e aplicação automática de `rel="noopener noreferrer"` em links externos ou com `target="_blank"`.
- **Importação JSON, upload local e persistência:** limites de tamanho/quantidade/schema estrito em `plans-logic.js`, `plans-service.js` e `plans.js`, validação de tamanho e MIME raster em `moments/modal.js`, normalização defensiva em `bujo-logic.js`, `moments-logic.js` e `storage-repository.js`, e atualização de `sw.js` (`nosso-cantinho-demo-v5`).

## [1.0.0] - Preparação da Versão Demo (Fases 1 a 3)

### Adicionado
- **Base modular e regras puras (`src/js/core/`):** extração da lógica de Bullet Journal (`bujo-logic.js`), Planos (`plans-logic.js`), normalização de feedback visual (`ui-feedback-logic.js`) e navegação/foco por teclado (`a11y-logic.js`).
- **Dados fictícios locais e reset (`src/js/services/demo-seed.js`):** seed inicial para Bullet Journal, Planos e Momentos no `localStorage`, com recuperação automática de JSON inválido e restauração completa pelo banner de demonstração.
- **Mídia e ícones locais (`assets/`):** ilustrações vetoriais SVG para Galeria e Momentos, ícones PWA SVG/PNG e faixas de áudio WAV sintéticas locais.
- **PWA e execução local:** `manifest.json` e `sw.js` com caminhos relativos (`./`), servidor HTTP estático sem dependências (`scripts/serve.js`) e verificador de sintaxe/JSON (`scripts/lint.js`).
- **Sistema acessível de feedback (`src/js/components/feedback.js`, `modal-a11y.js`):** toasts não bloqueantes (`role="status"` / `role="alert"`) e diálogos de confirmação (`role="alertdialog"`) com aprisionamento de foco e retorno ao acionador.
- **Suíte automatizada (`tests/`):** testes unitários com `node:test` para regras de negócio, seed/reset, acessibilidade e feedback, além de testes de integração sobre o servidor estático local.
- **Documentação:** criação de `ARCHITECTURE.md` e `CHANGELOG.md`.

### Melhorado
- **Acessibilidade:**
  - Adicionado skip link para o conteúdo principal, indicador `aria-current="page"` e estilo global `:focus-visible`.
  - Navegação completa por teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`) nas abas do Bullet Journal, na alternância de visualização de Momentos e no componente de abas.
  - Suporte completo a teclado (`Escape`, aprisionamento de `Tab`, retorno de foco) no lightbox da Galeria, modal de subtarefas de Planos e modal de novo Momento.
  - Cartões de Momentos navegáveis via setas e botões acessíveis com anúncio por `aria-live="polite"`.
  - Controles semânticos (`<button>`, `role="checkbox"`, `role="slider"`, `role="progressbar"`) e textos alternativos descritivos nas imagens.
  - Ajuste de contraste na paleta de cores e textos secundários.
- **Responsividade (360px a 1440px):** correção de grids com larguras mínimas fixas, quebra de formulários em telas estreitas, ajuste da barra de navegação mobile e layout responsivo dos gráficos de fallback.

### Removido / Sanitizado
- Remoção de dados pessoais, textos privados, referências a fotos antigas, placeholders externos, scripts externos não utilizados e autenticação por senha fixa no código-fonte.
- Substituição de todos os `window.alert` e `window.confirm` nativos por feedback visual integrado à interface.
