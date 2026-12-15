# Threat Model — Nosso Cantinho Digital (Versão Demo)

Este documento descreve a modelagem de ameaças da aplicação **Nosso Cantinho Digital (Versão Demo)**, considerando seu perfil como SPA/PWA estática em Vanilla JS com dados 100% fictícios no navegador.

---

## 1. Escopo, Ativos e Premissas

### 1.1 Arquitetura do Alvo
- **Shell estático:** `index.html` com roteamento client-side baseado em hash (`#/`) carregando templates HTML parciais de `./src/pages/`.
- **Módulos JS nativos:** código em `./src/js/` sem build step, sem backend e sem coleta de telemetria ou credenciais.
- **Armazenamento local:** `localStorage` (`nossoBujo`, `ourPlans`, `nossoMoments`, `nossoSyncQueue`).
- **PWA:** `manifest.json`, `offline.html` e `sw.js` (caches particionados `ncd-precache-v16`, `ncd-shell-v16`, `ncd-code-v16`, `ncd-pages-v16`, `ncd-assets-v16`, `ncd-runtime-v16`) exclusivamente para recursos locais da mesma origem.
- **Servidor estático local de desenvolvimento:** `scripts/serve.js` usando apenas `node:http`, `node:fs` e `node:path`.
- **Zero dependências externas em runtime:** fontes SIL OFL empacotadas localmente em `assets/fonts/` (`Fraunces` e `Caveat` WOFF2 + `OFL.txt`), ícones vetoriais SVG locais em camadas (`icons.js` e `assets/icons/ui/`), vinhetas SVG (`art.js`) e gráficos locais em SVG/HTML/CSS (`src/js/bujo/graph.js`); todas as CDNs externas foram removidas.

### 1.2 Ativos Protegidos
1. **Integridade de execução do DOM e da origem:** impedir execução de scripts arbitrários (XSS), sequestro de variáveis globais/DOM (DOM Clobbering) ou poluição de protótipos.
2. **Integridade do estado da aplicação:** manter estruturas válidas em `Store` e `localStorage` mesmo diante de arquivos importados malformados ou storage adulterado.
3. **Disponibilidade da interface:** evitar travamento da aba por arquivos JSON gigantes, aninhamento profundo ou imagens excessivas.
4. **Ausência de dados pessoais e credenciais:** garantir que a demo permaneça estritamente fictícia e sem vazamento de contexto de navegação (`Referrer-Policy`).

---

## 2. Fronteiras de Confiança (Trust Boundaries)

1. **TB-1 — Origem própria (100% `'self'`):** todos os recursos (fontes locais em `assets/fonts/`, ícones SVG em `icons.js` e `assets/icons/ui/`, vinhetas em `art.js`, texturas/doodles locais, gráficos em `graph.js` e módulos JS/CSS) são controlados pelo repositório, sem carregamento de origens de terceiros (`ALLOWED_EXTERNAL_URLS = []`).
2. **TB-2 — Entrada direta do usuário e arquivos locais:** formulários do Bujo/Planos/Momentos, upload de imagem (`FileReader`) e importação de arquivo `.json` em Planos são tratados como entrada não confiável.
3. **TB-3 — Persistência local (`localStorage`):** conteúdo salvo no navegador pode ser editado manualmente pelo usuário, extensões de terceiros ou scripts legados na mesma origem; é tratado como não confiável na leitura.
4. **TB-4 — Parâmetros de navegação (`location.hash`, `data-view`):** hashes e seletores de sub-módulos são tratados como entrada externa potencialmente malformada.
5. **TB-5 — Servidor HTTP local (`scripts/serve.js`) vs. sistema de arquivos:** requisições HTTP externas ao processo não podem escapar do diretório raiz da demo.

---

## 3. Matriz de Ameaças (STRIDE) e Controles

### 3.1 Cross-Site Scripting (XSS — Armazenado / Baseado em DOM / mXSS)
- **Ameaça:** injeção de `<script>`, event handlers inline (`onerror`, `onload`), `javascript:` em links/imagens, ou upload de `data:image/svg+xml` contendo `<script>` em Momentos ou Planos.
- **Vetores analisados:**
  - Importação de JSON em Planos com payloads HTML no campo `text` ou `targetDate`.
  - Upload de SVG malicioso via `FileReader` em `src/js/moments/modal.js`.
  - Inserção dinâmica de templates HTML em `src/js/router/router.js` e `src/js/components/journal.js`.
  - Fragmentos de URL em `window.location.hash`.
- **Controles implementados:**
  - Ausência total de `.innerHTML`, `eval()` e `new Function()` em `src/js/` (auditada em teste automatizado).
  - Construção de nós de UI exclusivamente com `createElement()` via `textContent` e atributos validados (`sanitizeAttribute()`).
  - Sanitização em duas camadas em `renderSafeHtml()`: `sanitizeHtml()` por whitelist (`ALLOWED_HTML_TAGS`, `DROP_VOID_TAGS`, `DROP_CONTENT_TAGS`) seguida de `DOMParser` inerte e `replaceChildren()`.
  - `sanitizeMediaUrl()` bloqueia `data:image/svg+xml`, `data:text/html`, `javascript:`, `vbscript:` e aceita apenas imagens raster base64 (`png`, `jpeg`, `jpg`, `gif`, `webp`, `avif`) ou caminhos relativos/HTTP(S) válidos.
  - CSP em `index.html` e `scripts/serve.js` bloqueia `'unsafe-inline'`, `'unsafe-eval'`, `<object>`, `<embed>`, `<base>` e `<iframe>`.

### 3.2 DOM Clobbering e Prototype Pollution
- **Ameaça:**
  - Elementos HTML com atributos `name` ou `id` colidindo com objetos globais (`window.frappe`, `window.location`, `document.forms`) ou propriedades internas de DOM/formulário (`attributes`, `childNodes`, `tagName`, `nodeType`, `reset`, `action`).
  - Payloads JSON com `__proto__`, `constructor` ou `prototype` adulterando cadeias de protótipo ou chaves dinâmicas em mapas (`collections`, `habits`).
- **Controles implementados:**
  - `sanitizeAttribute()` remove integralmente o atributo `name` e valida `id` contra formato seguro (`SAFE_DOM_ID_REGEX`) e contra a lista `DOM_CLOBBERING_RESERVED_NAMES` (`isSafeDomId()`).
  - `dom-helpers.js` lê `nodeType`, `tagName`, `attributes`, `childNodes` e `Document.body` usando descritores de protótipo nativos (`Node.prototype`, `Element.prototype`, `Document.prototype`) e expõe `safeResetForm()` usando `HTMLFormElement.prototype.reset`.
  - `sanitize-logic.js` mantém bloqueio preventivo de nomes/IDs reservados (incluindo `frappe`), e `src/js/bujo/graph.js` renderiza gráficos locais sem consultar `globalThis.frappe`.
  - `src/js/core/json-security.js`, `src/js/core/store.js` (`deepClone`), `src/js/core/bujo-logic.js` (`isSafeKey`) e `src/js/core/plans-logic.js` bloqueiam ou descartam `__proto__`, `constructor`, `prototype` e chaves reservadas de `Object.prototype`.
  - `src/js/components/plans.js`, `src/js/components/tabs.js` e `src/js/bujo/log.js` evitam interpolação direta de valores em seletores CSS (`querySelector`).

### 3.3 Negação de Serviço (DoS) e Corrupção por Importação JSON / Upload
- **Ameaça:**
  - Importação de arquivo `.json` com dezenas de megabytes, profundidade de aninhamento extrema (`[[[[...]]]]`) para causar stack overflow no `JSON.parse`, excesso de itens para esgotar `localStorage` (`QuotaExceededError`), ou tipos inesperados (`completed: "false"`, `targetDate: "invalido"`, campos arbitrários).
  - Upload de imagem gigante em Momentos travando `FileReader` ou estourando `localStorage`.
- **Controles implementados (`PLANS_IMPORT_LIMITS` e `parseJsonSafe`):**
  - Verificação pré-leitura em `src/js/components/plans.js`: extensão `.json`, MIME permitido, arquivo não vazio e `file.size <= 256 KB`.
  - Pré-varredura lexical `O(N)` (`measureJsonNestingDepth`) antes de `JSON.parse()` rejeitando profundidade maior que `8` níveis na importação (`20` no storage).
  - Inspeção iterativa pós-parse (`inspectJsonStructure`) sem recursão, limitando a `5.000` nós na importação (`20.000` no storage) e rejeitando chaves de protótipo.
  - Validação estrita de schema em `validateImportedPlans()`: entre `1` e `200` planos, até `50` subtarefas por plano, textos sem caracteres de controle e até `200` caracteres, `completed` restrito a booleano ou `0`/`1`, `id` inteiro seguro não negativo e único, `targetDate` validada em calendário real (`YYYY-MM-DD`) e rejeição de qualquer propriedade fora da whitelist.
  - Em Momentos (`src/js/moments/modal.js`, `src/js/core/moments-logic.js` e `src/js/core/sanitize-logic.js`), validação pré-leitura de tipo MIME raster permitido e tamanho máximo de `1,5 MB` (`1.536 KB` por arquivo, até `2.100 KB` em data URL base64), teto de `50` momentos e `3 MB` somados em `imageUrl`, além de limites de comprimento em `sanitizeMomentRecord()`.
  - `storage-repository.js` e `app-repositories.js` aplicam limites simétricos na leitura e na gravação (`3,5 MB`, profundidade `20` e `20.000` nós), recusando gravações acima do limite com erro claro e recuperando dados ilegíveis/excedentes sem sobrescrever a chave original (com quarentena `<chave>.recuperado.<timestamp>` na primeira gravação explícita).

### 3.4 URLs Maliciosas e Reverse Tabnabbing
- **Ameaça:** redirecionamentos para esquemas executáveis (`javascript:`), URLs protocol-relative (`//evil.example`), barras invertidas (`/\`), credenciais embutidas (`https://trusted.com@evil.com`), bypass por entidades HTML (`&#x6a;avascript:`), caracteres de controle C0/C1, ou abertura de links externos com acesso a `window.opener`.
- **Controles implementados:**
  - `sanitizeUrl()` decodifica entidades HTML em múltiplas passadas, remove caracteres invisíveis/de controle no probe, valida comprimento máximo (`2048` caracteres ou `2 MB` para `data:image/`), bloqueia credenciais em URLs HTTP/HTTPS e valida `URL.protocol` e `URL.hostname`.
  - `normalizeHashPath()` em `src/js/router/route-utils.js` descarta caracteres de controle e esquemas perigosos antes de atribuir `window.location.hash`.
  - `isExternalUrl()` e `buildSafeLinkRel()` garantem `rel="noopener noreferrer"` em qualquer `<a>` externo ou com `target="_blank"` criado por `createElement()`, `sanitizeHtml()` ou `renderSafeHtml()`.

### 3.5 Cadeia de Suprimentos e Service Worker
- **Ameaça:** injeção de scripts/CDNs externas, envenenamento de mensagens SW/janela, armazenamento de respostas opacas no cache ou vazamento de URL de origem via cabeçalho `Referer`.
- **Controles implementados:**
  - Eliminação completa das CDNs de tipografia (Google Fonts), iconografia (Font Awesome) e gráficos (Frappe Charts), restringindo a CSP em `index.html`, `offline.html` e `scripts/serve.js` a `default-src 'self'`, `script-src 'self'`, `style-src 'self'` e `font-src 'self'`.
  - Auditoria local (`scripts/audit-dependencies.js`) garante `ALLOWED_EXTERNAL_URLS = []` e ausência de `node_modules`/pacotes em `package.json`.
  - `Referrer-Policy: no-referrer` via `<meta>` e cabeçalho HTTP em `scripts/serve.js`.
  - Service Worker (`sw.js`) aplica estratégia `NETWORK_ONLY` para origens externas, valida respostas (`isCacheableResponse`) para evitar respostas opacas/erros no cache e valida mensagens `postMessage` por whitelist (`validateSwMessage`).

### 3.6 Clickjacking, MIME Sniffing e Path Traversal (Servidor Local)
- **Ameaça:** leitura de arquivos fora da raiz via `/..%2f..%2f`, interpretação incorreta de MIME ou embutimento em `<iframe>` malicioso.
- **Controles implementados em `scripts/serve.js`:**
  - Rejeição de encoding inválido (`400 Bad Request`), recusa imediata de segmentos ocultos iniciados por `.` (como `/.git`, `/.github`, `/.env`) com `403 Forbidden`, e validação estrita com `path.resolve()` + `fs.realpathSync()` contra a raiz canônica para impedir escape por path traversal ou links simbólicos (`403 Forbidden`).
  - Cabeçalhos `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin` e `Content-Security-Policy` com `frame-ancestors 'none'` para documentos HTML.

---

## 4. Riscos Residuais e Decisões Conhecidas

1. **Limitação de `<meta>` CSP para `frame-ancestors`:** navegadores ignoram `frame-ancestors` quando declarado em `<meta http-equiv="Content-Security-Policy">`. A diretiva é aplicada via cabeçalho HTTP em `scripts/serve.js`; em hospedagem puramente estática (como vitrine no GitHub Pages), o comportamento de enquadramento depende dos cabeçalhos padrão da plataforma.
2. **Eliminação de dependências externas:** sem CDNs nem `node_modules`, os riscos de disponibilidade de terceiros e ausência de SRI foram eliminados; eventuais futuras integrações externas exigiriam atualização explícita da CSP e de `scripts/audit-dependencies.js`.
3. **Natureza compartilhada do `localStorage`:** qualquer código executado na mesma origem (como extensões do navegador) pode ler ou alterar `nossoBujo`, `ourPlans`, `nossoMoments` e `nossoSyncQueue`. Esse risco residual é aceito porque a aplicação opera exclusivamente com dados fictícios de demonstração e restauração imediata.

---

## 5. Verificação Automatizada

Os controles descritos neste Threat Model são verificados continuamente por:
- `tests/security-and-lifecycle.test.js`: sanitização XSS, URLs maliciosas, proteção contra DOM Clobbering, `rel="noopener noreferrer"`, auditoria estática de anti-padrões (`innerHTML`, `style=`, `console.*`, links externos sem `noopener`, emojis).
- `tests/plans-logic.test.js` e `tests/services-layer.test.js`: limites e validação estrita de importação JSON maliciosa (tamanho, profundidade, Prototype Pollution, tipos inválidos, datas inválidas, campos extras).
- `tests/repository-layer.test.js`: recuperação de JSON corrompido, limites e validação de schema no storage.
- `tests/static-server.test.js`: bloqueio de path traversal, cabeçalhos de segurança HTTP e integridade dos recursos servidos.
