# Labels do Repositorio — Nosso Cantinho Digital (Versao Demo)

Este documento cataloga as labels padronizadas para organizacao de issues e pull requests do repositorio. A definicao estruturada correspondente encontra-se em [labels.json](./labels.json).

> **Observacao de estado atual:** como o repositorio ainda nao foi publicado em remoto, nenhuma acao remota foi executada. As labels estao documentadas e prontas para criacao apos a criacao do repositorio no GitHub.

---

## 1. Taxonomia de Labels

### Tipo e Area Tecnica
| Label | Cor (Hex) | Descricao | Quando Aplicar |
| --- | --- | --- | --- |
| `bug` | `#d73a4a` | Algo nao esta funcionando conforme o esperado. | Erros funcionais, regressao visual ou falha de comportamento. |
| `melhoria` | `#a2eeef` | Nova funcionalidade ou aprimoramento de fluxo existente. | Propostas de evolucao respeitando Vanilla JS sem frameworks. |
| `documentacao` | `#0075ca` | Atualizacoes ou melhorias em guias, ADRs e comentarios. | Alteracoes em `README.md`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, ADRs e guias. |
| `acessibilidade` | `#5319e7` | Melhorias de teclado, ARIA, foco, semantica ou contraste. | Navegacao por teclado, focus trap, leitores de tela e WCAG AA. |
| `seguranca` | `#b60205` | Controles de CSP, sanitizacao, validacao ou protecao de dados. | Regras de sanitizacao, headers HTTP, DOM Clobbering, Prototype Pollution ou Dependabot/CodeQL. |
| `testes` | `#0e8a16` | Adicao ou ajuste de testes automatizados e cobertura. | Novas suites em `tests/`, property-based/fuzzing, regressao ou gates em `scripts/coverage.js`. |
| `ci-infra` | `#1d76db` | Workflows do GitHub Actions, scripts, lint e configuracao. | Workflows em `.github/workflows/`, `scripts/lint.js`, `.editorconfig` e `.gitattributes`. |
| `dependencias` | `#0366d6` | Atualizacoes de GitHub Actions, CDNs ou auditoria de pacotes. | PRs do Dependabot, atualizacao de actions ou revisao de CDNs externas. |
| `pwa` | `#fbca04` | Manifesto, Service Worker e suporte offline-first. | Mudancas em `manifest.json`, `sw.js`, `sw-register.js` e compatibilidade com subdiretorios. |

### Triagem, Prioridade e Estado
| Label | Cor (Hex) | Descricao | Quando Aplicar |
| --- | --- | --- | --- |
| `triagem` | `#ededed` | Issue aguardando analise e classificacao inicial. | Aplicada automaticamente pelos templates de issue ate a revisao inicial. |
| `prioridade-alta` | `#d93f0b` | Impacto relevante em funcionalidade principal ou seguranca. | Correcoes urgentes de seguranca, perda de estado ou bloqueio de navegacao. |
| `prioridade-media` | `#fbca04` | Melhoria ou correcao importante sem bloqueio imediato. | Fluxos secundarios, refinamentos de UI/UX e cobertura incremental. |
| `prioridade-baixa` | `#c5def5` | Ajuste cosmetico ou melhoria incremental. | Pequenos polimentos visuais ou documentais sem urgencia. |
| `bloqueado` | `#b60205` | Aguardando definicao tecnica ou dependencia externa. | Itens dependentes de decisao arquitetural (ADR) ou ajuste previo. |
| `nao-publicar-dados` | `#e99695` | Revisao extra para garantir dados 100% ficticios e sem PII. | Qualquer alteracao em `demo-seed.js`, assets, textos ou exemplos de dados. |
| `boa-primeira-issue` | `#7057ff` | Tarefa bem delimitada e adequada para novas contribuicoes. | Escopo pequeno, bem especificado e facil de validar via `npm test`. |
| `nao-reproduzido` | `#cfd3d7` | Faltam passos ou evidencias para reproduzir o comportamento. | Relatos incompletos aguardando retorno da pessoa autora. |

---

## 2. Integracao com Automacoes Locais

- **Templates de Issue (`.github/ISSUE_TEMPLATE/`):**
  - `bug_report.yml` aplica `bug`, `triagem`.
  - `feature_request.yml` aplica `melhoria`, `triagem`.
  - `a11y_docs.yml` aplica `acessibilidade`, `documentacao`, `triagem`.
- **Dependabot (`.github/dependabot.yml`):**
  - `github-actions` aplica `dependencias`, `ci-infra`.
  - `npm` aplica `dependencias`, `seguranca`.

---

## 3. Como Aplicar apos a Publicacao Futura

Quando o repositorio remoto for criado no futuro, e possivel sincronizar o catalogo de [.github/labels.json](./labels.json) via GitHub CLI (`gh`):

```bash
node -e "
const fs = require('node:fs');
const labels = JSON.parse(fs.readFileSync('.github/labels.json', 'utf8'));
for (const l of labels) {
  console.log(JSON.stringify(l));
}
"
```

Ou aplicando cada item com `gh label create "<name>" --color "<color>" --description "<description>" --force` apos autenticar no repositorio oficial.
