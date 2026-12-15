# Estratégia de Testes e Metas de Cobertura — Nosso Cantinho Digital (Versão Demo)

Este documento define a política de qualidade de testes automatizados, a organização das suítes, a execução do relatório de cobertura usando exclusivamente **Node.js nativo** e as **metas mínimas documentadas** aplicadas no projeto.

---

## 1. Princípios

1. **Zero dependências externas:** toda a suíte utiliza apenas `node:test`, `node:assert/strict`, `node:http`, `node:fs`, `node:path` e `node:child_process`.
2. **Zero dependência de rede externa e zero fragilidade:** testes de integração HTTP sobem `scripts/serve.js` em `127.0.0.1` com porta efêmera (`0`); testes de fluxos críticos de UI usam mocks determinísticos de DOM, `fetch` e temporizadores sem `sleep` nem acesso à internet.
3. **Dados 100% fictícios e determinismo:** geradores de propriedade/fuzz utilizam PRNG determinístico com semente fixa (`createSeededRng`), garantindo reprodutibilidade total em falhas.

---

## 2. Organização das Suítes (`tests/`)

| Arquivo | Escopo Principal |
| --- | --- |
| `tests/bujo-logic.test.js` | Regras de negócio puras e reducer do Bullet Journal (logs diários, registro futuro, coleções, hábitos, finanças, humor do mês, gratidão diária, anos bissextos e normalização defensiva). |
| `tests/plans-logic.test.js` | Cálculo de progresso, sincronização pai-subtarefas, reordenação, validação estrita de importação JSON e `plansReducer`. |
| `tests/moments-service.test.js` | Ciclo de vida de momentos locais, curtidas, comentários e restauração de seed. |
| `tests/router-utils.test.js` | Normalização de hashes, remoção de query strings, bloqueio de esquemas inseguros e resolução de rotas/404. |
| `tests/store-and-reducers.test.js` | Imutabilidade do `Store`, `combineReducers`, `select` com `AbortSignal`, isolamento de falhas de listeners e `appReducer` / `momentsReducer`. |
| `tests/repository-layer.test.js` | Adaptadores de persistência (`StorageDriver`), isolamento por clone, recuperação de JSON corrompido/adulterado e normalização de `QuotaExceededError`. |
| `tests/services-layer.test.js` | Orquestração entre `appState`, repositórios e serviços (`BujoService`, `PlansService`, `MomentsService`) incluindo rollback em falha de gravação. |
| `tests/security-and-lifecycle.test.js` | Sanitização HTML/URL (`sanitizeHtml`, `sanitizeUrl`, `dom-helpers`), DOM Clobbering, Prototype Pollution, `rel="noopener noreferrer"`, CSP, `AbortController`, logger estruturado e auditoria estática de anti-padrões (zero `innerHTML`, zero `console.*`, zero `style=` inline e zero emojis). |
| `tests/error-boundary-and-ui.test.js` | Catálogo `AppError`, `ErrorBoundary`, fronteira global, utilitários compartilhados (`ui-shared`, `tabs`, `lifecycle`, `logger`, `json-security`) e desacoplamento dos módulos Bujo. |
| `tests/critical-ui-flows.test.js` | Fluxos críticos de interface com mocks determinísticos: `modal-a11y` (focus trap, `Escape`, backdrop), `feedback` (toasts/confirmDialog), `router` (abort de navegação rápida e fallback), `journal`, `dashboard` (Humor do mês e Gratidão de hoje em diálogos/sheets separados com desfazer), `graph` (gráficos locais sem CDN), `plans`, `moments/modal`, `gallery`, `audio` e `login`. |
| `tests/regression.test.js` | Testes de regressão nomeados (`REG-01` a `REG-21`) cobrindo bugs corrigidos e invariantes do redesign (mXSS/tags self-closing, entidades duplas, DOM Clobbering em `reset`/`Node.prototype`, Reverse Tabnabbing, Prototype Pollution, profundidade JSON, rollback em cota excedida, sincronização de subtarefas, deriva IEEE-754, IDs monotônicos, skip link, ícones SVG/gráficos locais, CSS sem hex fora de `tokens.css`, Home métricas vivas, edição de planos, gráfico agrupado, acabamento Fase 7, isolamento modal de Humor/Gratidão, persistência de duas imagens de 900 KB / limites simétricos / não sobrescrita em recuperação e largura >= 48px das tiras semanais mobile em 360px). |
| `tests/icons-and-art.test.js` | Integridade do sistema de ícones `pen-24`, orçamento de formas, camada `wash` sem stroke, validação de todos os `[data-icon]`/`[data-art]` e correspondência com os 97 SVGs em `assets/icons/ui/` precacheados no `sw.js`. |
| `tests/property-and-fuzz.test.js` | Testes baseados em propriedade (comutatividade, involução, limites de intervalo, roundtrip JSON) e fuzzing determinístico em funções puras (`bujo-logic`, `plans-logic`, `moments-logic`, `sanitize-logic`, `json-security`, `route-utils`, `a11y-logic`, `ui-feedback-logic`, `errors`, `store`) e importação JSON. |
| `tests/demo-seed-and-pwa.test.js` | Seed inicial, reset completo, entrada direta demo, integridade de `manifest.json`, pré-cache do `sw.js`, verificações genéricas sem literais de credencial e registro via `sw-register.js`. |
| `tests/pwa-enterprise.test.js` | Estratégias de cache por tipo de recurso (`pwa-cache-logic`), handlers do `sw.js`, proteção integral do precache contra poda por navegação, `offline.html`/`offline-page.js`, fila de sincronização local (`sync-queue-logic` / `sync-queue-service`), prompts de atualização/instalação (`pwa-ui-logic` / `pwa-manager`) e indicadores/painel de conectividade (`pwa-ui`). |
| `tests/static-server.test.js` | Servidor HTTP local (`scripts/serve.js`), cabeçalhos de segurança (CSP `'self'`, `X-Frame-Options`, `nosniff`), suporte a `HEAD`, `Content-Length`, `Accept-Ranges` e `Range` (`206`/`416`), bloqueio de path traversal, segmentos ocultos e symlinks via `realpathSync`, e disponibilidade dos recursos do `sw.js`. |
| `tests/ui-and-a11y.test.js` | Normalização acessível de toasts/diálogos e cálculo de navegação por teclado (abas WAI-ARIA, focus trap e visualizador de mídia). |
| `tests/repo-integrations.test.js` | Integridade dos workflows do GitHub Actions (matriz Node, CodeQL, dependency review, release manual desabilitado, `timeout-minutes`), Dependabot, templates de issue/PR, `CODEOWNERS`, `assets/ATTRIBUTION.md`, `.gitignore`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.editorconfig`, `.gitattributes`, labels documentadas, auditoria de dependências e ausência de emojis/PII. |

---

## 3. Como Executar Testes e Cobertura Nativa

- **Execução padrão da suíte:**
  ```bash
  npm test
  ```
- **Relatório completo de cobertura nativa + verificação de metas mínimas:**
  ```bash
  npm run test:coverage
  ```
  O script [scripts/coverage.js](../scripts/coverage.js) executa `node --test --experimental-test-coverage` com repórteres nativos `spec` (tabela no terminal) e `lcov` (arquivo `coverage/lcov.info`), validando automaticamente os gates documentados abaixo.

---

## 4. Metas Mínimas Documentadas e Escopo

Os limiares são validados automaticamente em `scripts/coverage.js` e no workflow de CI (`.github/workflows/ci.yml`):

| Camada / Gate | Escopo de Arquivos | Linhas (Mín.) | Branches (Mín.) | Funções (Mín.) | Regra Adicional |
| --- | --- | --- | --- | --- | --- |
| **Núcleo Crítico** | `src/js/core/**`, `src/js/repositories/**`, `src/js/services/**`, `src/js/moments/moments-service.js`, `src/js/router/route-utils.js` | **95%** | **88%** | **95%** | **100%** dos arquivos da camada precisam constar no relatório (nenhum módulo crítico pode ficar sem cobertura). |
| **Escopo Global Exercitado** | Todos os módulos em `src/js/**` carregados nos testes em Node.js | **82%** | **80%** | **80%** | Inclui controladores críticos de UI (`router.js`, `journal.js`, `plans.js`, `modal-a11y.js`, `feedback.js`, `error-boundary.js`, `tabs.js`, `ui-shared.js`, `audio.js`, `login.js`, `gallery.js`, `moments/modal.js`, `bujo/graph.js`). |

### Transparência sobre Módulos Visuais Exclusivos de Navegador
Os arquivos estritamente acoplados ao DOM completo de sub-views visuais (`src/js/app.js`, `src/js/bujo/{collections,finances,future-log,habits,log}.js`, `src/js/moments/{moments,gallery-view}.js`, `src/js/components/media-viewer.js`) têm suas regras de negócio e cálculos testados indiretamente nas camadas `core/` e `services/` e são verificados em integridade estática e HTTP (`static-server.test.js`, `error-boundary-and-ui.test.js`), além de inspeção em Chromium headless quando disponível no ambiente local (`src/js/bujo/dashboard.js` também conta com cobertura direta de fluxos em `tests/critical-ui-flows.test.js`).
