# Política de Segurança — Nosso Cantinho Digital (Versão Demo)

## 1. Escopo e Natureza do Projeto

O **Nosso Cantinho Digital (Versão Demo)** é uma aplicação estática de portfólio (SPA/PWA) executada inteiramente no navegador em **Vanilla JavaScript (ES Modules)**, sem servidor de aplicação, sem banco de dados remoto e sem autenticação real.

- **Dados 100% fictícios:** nenhum dado pessoal, credencial real ou informação sensível é coletada, armazenada ou transmitida.
- **Persistência local:** todas as alterações ficam restritas ao `localStorage` do navegador do visitante e podem ser restauradas a qualquer momento pelo botão **Restaurar dados demo**.
- **Vitrine estática:** quando publicado em hospedagem estática (como GitHub Pages), o objetivo exclusivo é a apresentação demonstrativa do projeto.

---

## 2. Controles de Segurança Implementados

### 2.1 Content Security Policy (CSP) e Cabeçalhos HTTP
- **`index.html`** e **`offline.html`** definem `<meta http-equiv="Content-Security-Policy">` restritiva sem `'unsafe-inline'` e sem `'unsafe-eval'`:
  - `default-src 'self'`, `base-uri 'none'`, `object-src 'none'`, `form-action 'self'`, `frame-src 'none'`, `script-src 'self'`, `style-src 'self'`, `font-src 'self'`, `connect-src 'self'`, `media-src 'self'`, `manifest-src 'self'`, `worker-src 'self'`, `child-src 'self'`.
  - Tipografia de sistema (`tokens.css`), ícones vetoriais SVG locais (`src/js/components/icons.js` e `assets/icons/ui/` via `src/css/base/icons.css`) e gráficos locais em `src/js/bujo/graph.js` eliminaram integralmente as dependências externas (Google Fonts, Font Awesome e Frappe Charts).
  - `img-src 'self' data:` permite apenas imagens locais (WebP, PNG e ícones SVG) e imagens raster carregadas localmente via `FileReader`.
- **`index.html`** e **`offline.html`** definem `<meta name="referrer" content="no-referrer">`.
- **`scripts/serve.js`** envia cabeçalhos adicionais no servidor estático local: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: no-cache` para `sw.js`, suporte a `HEAD` e `Range` (`206` / `416`), além de `Content-Security-Policy` com `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin` e `Permissions-Policy` restritiva para documentos HTML.

### 2.2 Proteção contra XSS, DOM Clobbering e Prototype Pollution
- **Zero `innerHTML` e zero `eval`/`Function`:** a interface é montada com `createElement()` (`textContent`) e `renderSafeHtml()`, que combina sanitização por whitelist (`sanitizeHtml`) e parsing em documento inerte (`DOMParser`) com reconstrução via `replaceChildren()`.
- **Proteção contra DOM Clobbering:**
  - Remoção do atributo `name` da whitelist de `sanitizeAttribute()`.
  - Bloqueio de identificadores `id` que colidam com globais ou propriedades DOM/Form reservadas (`DOM_CLOBBERING_RESERVED_NAMES` e `isSafeDomId()`).
  - Leitura de propriedades DOM via descritores nativos de `Node.prototype`, `Element.prototype`, `Document.prototype` e `safeResetForm()` (`HTMLFormElement.prototype.reset`) em `src/js/core/dom-helpers.js`.
  - Bloqueio preventivo de identificadores reservados (incluindo `frappe`) mantido em `sanitize-logic.js`, enquanto `src/js/bujo/graph.js` opera apenas com gráficos locais em SVG/HTML/CSS sem carregar `globalThis.frappe`.
- **Proteção contra Prototype Pollution:** bloqueio e filtragem das chaves `__proto__`, `constructor` e `prototype` em `parseJsonSafe()`, `deepClone()`, `normalizeBujoState()` e `validateImportedPlans()`.

### 2.3 Sanitização de URLs e Links Externos
- `sanitizeUrl()` e `sanitizeMediaUrl()` bloqueiam `javascript:`, `vbscript:`, `file:`, `blob:`, `filesystem:`, `data:text/html`, `data:image/svg+xml`, URLs protocol-relative (`//`), barras invertidas (`/\`, `\`), caracteres de controle C0/C1, entidades HTML ofuscadas e credenciais embutidas (`usuario:senha@host`).
- `buildSafeLinkRel()` e `isExternalUrl()` garantem automaticamente `rel="noopener noreferrer"` em qualquer link `<a>` externo ou com `target="_blank"` processado por `sanitizeHtml()`, `renderSafeHtml()` ou `createElement()`.

### 2.4 Validação Estrita e Limites de Importação JSON e Upload Local
- **Importação de Planos (`src/js/core/json-security.js`, `src/js/core/plans-logic.js`, `src/js/services/plans-service.js`, `src/js/components/plans.js`):**
  - Limite máximo de arquivo/payload: `256 KB` (`262.144` bytes).
  - Limite de profundidade JSON verificado em `O(N)` antes de `JSON.parse`: `8` níveis (e `12` no parser genérico).
  - Limite de nós estruturais: `5.000` nós.
  - Limites de domínio: mínimo `1` e máximo `200` planos por arquivo, máximo `50` subtarefas por plano, máximo `200` caracteres por texto.
  - Whitelist estrita de campos (`id`, `text`, `completed`, `targetDate`, `subtasks` no plano; `id`, `text`, `completed` na subtarefa), verificação de tipos, unicidade de IDs e validação de data calendário (`YYYY-MM-DD`).
- **Upload local de imagem em Momentos (`src/js/moments/modal.js`, `src/js/core/moments-logic.js`):**
  - Limite de `1,5 MB` (`1.536 KB`) e validação de tipos MIME raster (`PNG`, `JPEG`, `GIF`, `WebP`, `AVIF`) antes da leitura com `FileReader`.
- **Repositórios de persistência e fila offline (`src/js/repositories/`, `src/js/core/sync-queue-logic.js`):**
  - Leitura via `parseJsonSafe()` (limite `2 MB`, profundidade `20`, `20.000` nós) e validação de schema com recuperação automática para seed seguro.
  - A fila de sincronização local (`nossoSyncQueue`) limita até `200` operações, payloads sanitizados sem chaves de protótipo até `64 KB` (com resumo automático de `data:image/` grandes), e mensagens do Service Worker são validadas por whitelist em `validateSwMessage()`.

---

## 3. Verificação e Auditoria

Para validar sintaxe, regras de segurança, CSP, sanitização e importações maliciosas:

```bash
npm run lint
npm test
```

---

## 4. Relato de Vulnerabilidades

Caso identifique algum comportamento inseguro ou falha nos controles documentados neste repositório:

1. Evite divulgar detalhes exploráveis publicamente antes de uma correção.
2. Utilize o mecanismo privado de **Security Advisories** do repositório ou abra uma issue discreta solicitando canal privado, sem incluir dados pessoais sensíveis.
3. Consulte o documento [docs/THREAT-MODEL.md](./docs/THREAT-MODEL.md) para detalhes sobre fronteiras de confiança, ameaças avaliadas e riscos residuais aceitos no contexto de demonstração.
