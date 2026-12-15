# Arquitetura — Nosso Cantinho Digital (Versão Demo)

Este documento descreve a arquitetura técnica da versão pública de demonstração do **Nosso Cantinho Digital**, uma Single Page Application (SPA) e Progressive Web App (PWA) construída integralmente em **JavaScript puro (Vanilla JS / ES Modules)**, HTML5 e CSS3 modular, sem etapas de build ou frameworks.

---

## 1. Visão Geral e Princípios

- **Zero build step no frontend:** o navegador carrega `index.html`, `./src/css/main.css` e `./src/js/app.js` diretamente via módulos ES nativos (`type="module"`).
- **Zero dependências de runtime no repositório (`node_modules` ausente):** scripts de execução local (`scripts/serve.js`), verificação de sintaxe (`scripts/lint.js`) e testes (`tests/*.test.js`) utilizam apenas a biblioteca padrão do Node.js (`node:http`, `node:fs`, `node:test`, `node:assert/strict`).
- **Separação entre regras puras e camada de interface (DOM):** cálculos, validações, normalização de rotas e lógica de acessibilidade ficam isolados em `src/js/core/` para permitir testes unitários determinísticos sem necessidade de navegador.
- **Compatibilidade com subdiretórios estáticos:** todos os caminhos internos (`./assets/...`, `./src/...`, `./manifest.json`, `./sw.js`) e rotas de navegação (`#/`) são relativos, permitindo servir o projeto tanto na raiz de um domínio quanto em um subdiretório estático.

---

## 2. Organização em Camadas

### 2.1 Shell e Ponto de Entrada (`index.html` e `src/js/app.js`)
- `index.html` define a estrutura fixa da aplicação: skip link (`.skip-link`), barra superior mobile (`.mobile-topbar`), navegação responsiva (`.app-nav` como barra inferior no mobile com sheet `#nav-more-sheet`, trilho lateral no tablet e sidebar no desktop), painel de controle da demonstração (`#demo-panel` com `#reset-demo-btn`), barra/banners e modal PWA (`.pwa-toolbar`, `#pwa-update-banner`, `#pwa-install-banner`, `#pwa-status-modal`) e o container principal `<main id="app" tabindex="-1">`.
- `src/js/app.js` executa no `DOMContentLoaded`:
  1. Instala a fronteira global de erro via `installGlobalErrorBoundary()`.
  2. Inicializa e hidrata o estado previsível da aplicação via `appState.ensureInitialized()`.
  3. Inicia o gerenciador PWA (`pwaManager.start()`, que registra o Service Worker) e conecta os controles de UI PWA (`initPwaUi()`).
  4. Conecta o skip link (`bindSkipLink()`) e a navegação responsiva do shell (`initShellNavigation({ onResetDemo })`).
  5. Intercepta cliques em `[data-link]` para fechar painéis do shell (`closeShellOverlays()`) e acionar `onNavigate()`.
  6. Liga os botões de reset (`#reset-demo-btn` / `#more-reset-demo-btn`) ao diálogo acessível `showConfirmDialog()`, executando `appState.resetAll()`, `pwaManager.discardPending()`, feedback visual (`showToast()`) e recarga da rota atual.
  7. Carrega a rota inicial via `loadPage()`.

### 2.2 Roteamento Baseado em Hash (`src/js/router/`)
- `routes.js`: mapeia rotas (`#/`, `#/login`, `#/momentos`, `#/galeria`, `#/planos`, `#/journal`, `#/audios`, `#/integrations` e fallback `'404'`) para templates HTML em `./src/pages/` e suas funções de inicialização (`init`).
- `route-utils.js`: contém `normalizeHashPath()` e `resolveRoute()`, que normalizam hashes vazios, barras finais e query strings para chaves consistentes (`#/...`).
- `navigation.js`: coordena `onNavigate()`, interceptação segura do skip link (`bindSkipLink()`) e painéis responsivos do shell (`initShellNavigation()`, `closeShellOverlays()`).
- `router.js`: `loadPage()` resolve a rota atual, atualiza `document.body.dataset.route`, atualiza `#topbar-title` e `#topbar-section-icon`, mantém `#topbar-brand-mark` oculto na barra superior mobile, coordena o estado visual e `aria-current="page"` na navegação (incluindo o sheet "Mais"), envolve o carregamento e a inicialização da rota em `createErrorBoundary()` com escopo isolado, busca o template HTML via `fetch()`, trata respostas `X-Offline-Fallback: 1`, injeta via `renderSafeHtml()`, hidrata ícones e vinhetas (`hydrateIcons()` e `hydrateArt()`), executa `route.init()` e ajusta o foco para `#app` em navegações subsequentes.

### 2.3 Domínio Puro e Estado Previsível (`src/js/core/`)
Módulos livres de DOM, 100% testáveis em Node.js:
- `store.js`: container unidirecional (`createStore`, `combineReducers`, `deepClone`) com `dispatch(action)`, `getState()`, `subscribe()` e `select()` integrados a `AbortSignal`.
- `app-reducer.js`: reducer raiz (`appReducer`, `createInitialAppState`) que combina as fatias `bujo`, `plans`, `moments` e `meta` (estado de inicialização e último erro).
- `errors.js`: catálogo canônico (`ERROR_CODES`, `ERROR_MESSAGES`), classe `AppError`, `normalizeError()`, `toUserErrorMessage()`, `okResult()` e `failResult()`.
- `bujo-logic.js`: regras e cálculos do Bullet Journal (logs diários, registro futuro, coleções, hábitos, finanças, humor mensal e gratidão diária) e `bujoReducer`.
- `plans-logic.js`: cálculo de progresso, manipulação imutável de planos e subtarefas, reordenação, validação de importação JSON e `plansReducer`.
- `moments-logic.js`: sanitização e validação de registros de momentos, curtidas, comentários e `momentsReducer`.
- `sanitize-logic.js`, `json-security.js` e `dom-helpers.js`: sanitização por whitelist (`sanitizeHtml`, `sanitizeUrl`, `sanitizeMediaUrl`, `sanitizeAttribute`, `buildSafeLinkRel`), proteção contra DOM Clobbering e Prototype Pollution (`isSafeDomId`, `parseJsonSafe`) e construção segura de nós DOM (`createElement`, `renderSafeHtml`, `safeResetForm`) sem `innerHTML`.
- `ui-feedback-logic.js`, `a11y-logic.js`, `lifecycle.js` e `logger.js`: normalização de toasts e diálogos, navegação por teclado/focus trap, gerenciamento de ciclo de vida com `AbortController` e logger estruturado.

### 2.4 Repositórios de Dados (`src/js/repositories/`)
Camada de persistência com interfaces claras desacoplada do domínio e da UI:
- `storage-repository.js`: define o contrato `StorageDriver` (`createBrowserStorageDriver`, `createMemoryStorageDriver`, `resolveStorageDriver`) e a fábrica `createEntityRepository()` com operações explícitas (`exists`, `load`, `read`, `save`, `write`, `reset`), isolamento por clonagem, alinhamento de limites de leitura/gravação (`3,5 MB`, profundidade `20`, `20.000` nós), validação de schema e recuperação não destrutiva de JSON corrompido ou acima do limite (sem sobrescrever a chave com o seed e movendo conteúdo ilegível para quarentena `<chave>.recuperado.<timestamp>` na primeira gravação explícita).
- `app-repositories.js`: compõe os repositórios `bujo`, `plans` e `moments` em `createAppRepositories()`, expondo `loadAll()` e `resetAll()`.

### 2.5 Serviços de Aplicação (`src/js/services/` e `src/js/moments/moments-service.js`)
Orquestram o `Store` e os `Repositories`, expondo APIs de negócio e assinaturas reativas para a interface:
- **Serviços de Aplicação (`src/js/services/` e `src/js/moments/moments-service.js`):**
  - `app-store.js`: `createAppStateContainer()` e singleton `appState` coordenam hidratação inicial, persistência por fatia com rollback automático em erro de gravação, gancho `onPersistedMutation()` e reset atômico.
  - `bujo-service.js`, `plans-service.js`, `moments-service.js`, `demo-seed.js`: regras de negócio desacopladas de DOM/storage.
  - `sync-queue-service.js`: fila de sincronização local persistente (`nossoSyncQueue`) com enfileiramento automático de mutações offline, replay FIFO em reconexão (`online` ou evento `sync`), controle de tentativas e limpeza segura.
  - `sw-register.js`: registra `./sw.js` (`{ type: 'module' }`), monitora `waiting`/`updatefound`/`controllerchange`, envia `SKIP_WAITING` sob demanda e valida mensagens do Service Worker.
  - `pwa-manager.js`: orquestra conectividade, ciclo de atualização do Service Worker, prompt de instalação (`beforeinstallprompt` / `appinstalled`) e fila local.

### 2.6 Camada de Interface e Padrões Compartilhados (`src/js/components/`, `src/js/moments/`, `src/js/bujo/`)
- `error-boundary.js`: `createErrorBoundary()` e `installGlobalErrorBoundary()` padronizam captura de falhas síncronas/assíncronas e renderização acessível de fallback (`role="alert"`) com opções de tentar novamente, restaurar dados demo e voltar ao início.
- `feedback.js` e `modal-a11y.js`: fornecem `showToast`, `showConfirmDialog` e `createModalController` (foco inicial, aprisionamento de `Tab`, `Escape`, botão de fechar, clique em backdrop e retorno de foco).
- `tabs.js` (`createTabController`) e `ui-shared.js` (`createMonthNavigator`, `createProgressBar`, `updateProgressBar`, `createSafeMediaImage`, `renderDailyLogList`, `bindDailyLogInteractions`): eliminam duplicação de interface entre `bujo/`, `components/` e `moments/`.
- `journal.js`: shell de 6 abas com persistência de sessão (`sessionStorage`) e carregador assíncrono protegido por `createErrorBoundary` para os templates em `src/pages/bujo/*.html` e módulos em `src/js/bujo/` (`dashboard`, `log`, `future-log`, `collections`, `habits`, `finances`, com `graph.js` dobrado dentro de `habits` e `finances`).
- `moments/`: coordena grade direta (`gallery-view.js`) e modal de adição local (`modal.js`), integrada ao visualizador compartilhado `#media-viewer` e reagindo a mudanças via `momentsService.subscribe()`.
- `components/`: controla painel inicial de Hoje (`home.js`), adição rápida de registro (`quick-add.js`), visualizador compartilhado de mídia (`media-viewer.js`), ícones SVG locais `pen-24` em camadas (`icons.js`), vinhetas e composição "mesa para dois" do login (`art.js`), galeria (`gallery.js`), planos e metas (`plans.js`), reprodutor de áudio (`audio.js`), abas genéricas (`tabs.js`), entrada direta de demonstração (`login.js`) e lista conceitual de integrações (`integrations.js`).

---

## 3. Estratégia Offline-First e PWA Empresarial

- **Manifesto (`manifest.json`):** configura `start_url: "./"`, `scope: "./"`, `display: "standalone"` e ícones locais em SVG e PNG (`192x192` e `512x512`).
- **Estratégias de Cache por Tipo de Recurso (`src/js/core/pwa-cache-logic.js` e `sw.js`, versão `v16`):**
  - `precache`: bucket próprio `ncd-precache-v16` populado no `install` (`urlsToCache`) e nunca podado pelas navegações em runtime.
  - `navigation` (shell HTML `./`, `./index.html`, `./offline.html`): **Network-First** com timeout (`3500 ms`), cache no bucket `ncd-shell-v16` e fallback sequencial para `./index.html`, `./offline.html` e resposta HTML mínima de emergência.
  - `page` (fragmentos parciais em `./src/pages/*.html`): **Stale-While-Revalidate** no bucket `ncd-pages-v16`, com fallback estruturado `OFFLINE_FALLBACK_FRAGMENT_HTML` (`X-Offline-Fallback: 1`) tratado pelo roteador.
  - `code` (`.js`, `.mjs`, `.css`, `manifest.json`): **Stale-While-Revalidate** no bucket `ncd-code-v16` para transição instantânea e atualização em segundo plano sem interferir nos limites de `navigation`.
  - `media` (`.webp`, `.png`, `.svg`, `.wav`, `.woff2`, fontes locais, texturas, doodles e ícones UI em `./assets/icons/ui/`): **Cache-First** no bucket `ncd-assets-v16` com limite de entradas (`maxEntries`) e fallback vetorial local (`./assets/icons/offline-placeholder.svg`).
  - `data` (JSON same-origin): **Network-First** com timeout no bucket `ncd-runtime-v16` e fallback JSON `{ ok: false, offline: true }`.
  - `external` (origens externas) e métodos diferentes de `GET`: **Network-Only** (nunca cacheados pelo Service Worker).
- **Ciclo de Atualização Controlado:** `install` não executa `skipWaiting()` automaticamente. Quando há nova versão em `waiting`, a UI (`pwa-ui.js`) exibe o banner de atualização; apenas mediante confirmação do usuário o cliente envia `SKIP_WAITING` e recarrega ao ocorrer `controllerchange`.
- **Prompt de Instalação e Status Discreto:** captura `beforeinstallprompt` / `appinstalled`, detecta modo `standalone`, exibe banner discreto somente em exceções (offline/falha de sincronização em `#pwa-exception-banner`), linha de status no rodapé da navegação (`#shell-status-btn` / `#demo-panel-overlay`) e modal acessível (`#pwa-status-modal`).
- **Fila de Sincronização Local (`sync-queue-logic.js` e `sync-queue-service.js`):** mutações em `bujo`, `plans` e `moments` executadas offline são persistidas no `localStorage` (`nossoSyncQueue`) com validação de schema e limites, agenda Background Sync (`ncd-sync-queue`) quando suportado e executa replay FIFO ao retornar `online`.

---

## 4. Acessibilidade e Responsividade

- **Navegação por teclado:**
  - Skip link para `#app`, links da barra de navegação com `aria-current="page"` e `:focus-visible` global de alto contraste.
  - Padrão WAI-ARIA `tablist` / `tab` / `tabpanel` com `ArrowLeft`, `ArrowRight`, `Home` e `End` nas 6 abas do Diário e em `tabs.js`.
  - Visualizador compartilhado (`#media-viewer` para Galeria e Momentos), diálogo rápido de registro, modal de subtarefas, modal de novo momento, painel PWA e diálogo de confirmação implementam `role="dialog"` / `role="alertdialog"`, `aria-modal="true"`, aprisionamento de `Tab`/`Shift+Tab`, fechamento por `Escape` e devolução de foco ao elemento acionador.
  - A grade de Momentos abre o visualizador compartilhado com controles >= 48px, atalhos de teclado (`ArrowLeft`/`ArrowRight`/`Escape`) e gesto horizontal em dispositivos touch.
  - Player de áudio expõe controle deslizante acessível (`role="slider"` com setas, `Home` e `End`).
- **Semântica, temas e contraste:** suporte nativo a modo claro e escuro via `tokens.css` (`prefers-color-scheme`), ícones decorativos com `aria-hidden="true"`, imagens locais com `alt` descritivo, controles interativos nativos (`<button>`) e paleta com contraste adequado em ambos os esquemas de cor.
- **Responsividade (360px a 1440px):** navegação adaptativa (barra inferior + sheet `#nav-more-sheet` no mobile, trilho lateral de `88px` no tablet e barra lateral de `248px` no desktop), grids responsivos de 4/8/12 colunas, modais que se comportam como bottom sheets no mobile (`dialog.css`) e grades com rolagem dedicada quando necessário.

---

## 5. Dependências Externas Eliminadas (100% Local)

Todas as antigas dependências externas via CDN (Google Fonts, Font Awesome via `cdnjs.cloudflare.com` e Frappe Charts via `cdn.jsdelivr.net`) foram **eliminadas** do código da aplicação:

- **Tipografia:** fontes de sistema definidas via tokens em `src/css/base/tokens.css` (`--font-sans` e `--font-display`).
- **Iconografia:** ícones vetoriais SVG locais via `src/js/components/icons.js` e coleção `assets/icons/ui/` (`src/css/base/icons.css`).
- **Gráficos (`src/js/bujo/graph.js`):** gráficos locais em SVG puro (`buildFinanceGroupedBarChartSvg`, `buildFinanceLineChartSvg`, `buildHabitsBarChartSvg`), barras acessíveis (`renderFallbackBarList`) e tabela expansível (`<details>`), sem qualquer script de terceiros.
- **CSP e Auditoria:** `index.html`, `offline.html` e `scripts/serve.js` aplicam `default-src 'self'`, `script-src 'self'`, `style-src 'self'` e `font-src 'self'`, e `scripts/audit-dependencies.js` mantém `ALLOWED_EXTERNAL_URLS` vazio (`[]`).

---

## 6. Decisões Arquiteturais e Trade-offs

Os registros completos de decisão arquitetural encontram-se em [docs/adr/](./docs/adr/README.md):
- [ADR 0001](./docs/adr/0001-camada-estado-previsivel-vanilla-js.md): camada de estado previsível sem frameworks.
- [ADR 0002](./docs/adr/0002-padrao-repositorio-e-adaptadores-persistencia.md): padrão repositório e adaptadores de persistência.
- [ADR 0003](./docs/adr/0003-fronteira-de-erro-e-tratamento-padronizado.md): fronteira de erro na UI e catálogo padronizado de erros.
- [ADR 0004](./docs/adr/0004-eliminacao-duplicacao-componentes-ui-compartilhados.md): unificação de componentes e utilitários de UI compartilhados.

Principais trade-offs da solução:
1. **Vanilla JS + ES Modules sem bundler vs Framework/Vite:** reduz complexidade operacional e garante execução direta por qualquer servidor estático. Trade-off: exige manter explicitamente a lista `urlsToCache` em `sw.js` sincronizada com novos arquivos (mitigado por testes automatizados que validam cada entrada do `sw.js`).
2. **Hash routing (`#/`) vs History API (`pushState`):** evita erros 404 em recarregamentos de sub-rotas quando hospedado em servidores estáticos simples ou subdiretórios sem reescrita de URL. Trade-off: URLs incluem o prefixo `#/`.
3. **`localStorage` + seed fictício vs Backend/IndexedDB:** atende ao propósito de demonstração offline-first com reset instantâneo e zero infraestrutura de servidor. Trade-off: dados ficam limitados ao navegador local e à cota do `localStorage`.
4. **Testes em `node:test` + servidor HTTP real vs suíte com navegador headless:** mantém o repositório leve e livre de binários pesados no `node_modules`. Testes de unidade cobrem as regras puras em `src/js/core/` e testes de integração validam o servidor `scripts/serve.js`, templates servidos e integridade do Service Worker/Manifest. A verificação interativa automatizada em navegador headless permanece registrada como etapa complementar fora do ambiente atual.
