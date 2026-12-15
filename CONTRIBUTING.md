# Guia de Contribuicao — Nosso Cantinho Digital (Versao Demo)

Agradecemos o interesse em contribuir para o **Nosso Cantinho Digital (Versao Demo)**. Este guia descreve os principios tecnicos, as regras de seguranca e privacidade, o fluxo de trabalho e as verificacoes obrigatorias antes de enviar alteracoes.

Ao participar deste projeto, voce concorda em seguir o nosso [Codigo de Conduta](./CODE_OF_CONDUCT.md).

---

## 1. Principios Inegociaveis do Projeto

Antes de propor qualquer alteracao, observe as diretrizes centrais desta versao de demonstracao:

1. **Vanilla JS sem frameworks ou bundlers:** todo o codigo do frontend usa apenas JavaScript puro (ES Modules nativos), HTML5 e CSS3 modular, sem `node_modules` de runtime ou build steps obrigatorios.
2. **Dados 100% ficticios e zero dados pessoais:** nenhum dado pessoal real, credencial, token, e-mail real ou midia privada deve ser adicionado em codigo, assets, testes ou documentacao.
3. **Zero emojis:** nao utilize emojis em codigo, templates HTML, CSS, documentacao, templates ou mensagens de configuracao (verificado automaticamente em testes).
4. **Proposito de vitrine estatica:** quando publicado no GitHub Pages no futuro, o objetivo e exclusivamente apresentar o projeto como demonstracao interativa, nao operar como aplicacao de producao ou coletar dados reais.
5. **Padroes de qualidade e seguranca:** leia [ARCHITECTURE.md](./ARCHITECTURE.md), [SECURITY.md](./SECURITY.md) e os registros em [docs/adr/](./docs/adr/README.md).

---

## 2. Configuracao do Ambiente Local

### Pre-requisitos
- **Node.js 20+** (versoes 20, 22 e 24 validadas na matriz de CI).
- Nenhum `npm install` e necessario para executar ou testar o projeto.

### Comandos Disponiveis
- Iniciar o servidor estatico local (`http://127.0.0.1:8080`):
  ```bash
  npm start
  ```
- Verificar sintaxe JS (`node --check`) e validade de arquivos JSON:
  ```bash
  npm run lint
  ```
- Executar toda a suite de testes nativa (`node:test`):
  ```bash
  npm test
  ```
- Executar relatorio de cobertura nativo e validar metas minimas por camada:
  ```bash
  npm run test:coverage
  ```
- Executar auditoria local de dependencias e cadeias de suprimentos (CDNs e workflows):
  ```bash
  npm run audit:deps
  ```

---

## 3. Padroes de Codigo e Arquitetura

### Separacao de Camadas
- `src/js/core/`: funcoes puras de dominio, estado, validacao, sanitizacao e acessibilidade. **Nao deve importar nem acessar DOM diretamente** (exceto `dom-helpers.js` usando `document` injetavel).
- `src/js/repositories/`: adaptadores de persistencia e validacao de schema no `localStorage`.
- `src/js/services/`: orquestracao entre `Store`, repositorios e regras de dominio.
- `src/js/components/`, `src/js/bujo/`, `src/js/moments/`: controladores de interface que consomem os servicos e constroem DOM com `createElement()` / `renderSafeHtml()`.

### Regras de Seguranca e Higiene Obrigatorias
- **Proibido `innerHTML`, `eval()` e `new Function()`** em `src/js/`.
- **Proibido `console.*`** em `src/js/` fora de `src/js/core/logger.js`.
- **Proibido `window.alert`, `window.confirm` e `window.prompt`** (utilize `showToast` e `showConfirmDialog`).
- **Proibido `style="..."` inline** em templates HTML ou geracao dinamica de HTML.
- **Caminhos relativos (`./`):** todo asset, modulo, manifesto ou entrada do Service Worker deve usar caminhos relativos para compatibilidade com subdiretorios.
- **Service Worker (`sw.js`):** ao adicionar novos arquivos HTML, CSS, JS ou assets locais da aplicacao, inclua-os em `urlsToCache` em `sw.js` e incremente `CACHE_NAME` quando alterar ativos cacheados.
- **Formatacao:** siga as regras de [.editorconfig](./.editorconfig) (UTF-8, LF, 4 espacos para JS/HTML/CSS, 2 espacos para JSON/YAML/Markdown) e [.gitattributes](./.gitattributes).

---

## 4. Como Contribuir (Issues e Pull Requests)

### Abrindo Issues
- Utilize um dos formularios estruturados em `.github/ISSUE_TEMPLATE/` (erro/bug, melhoria ou acessibilidade/documentacao).
- Nao inclua dados pessoais, logs com informacoes reais ou detalhes de vulnerabilidades exploraveis em issues publicas.
- Consulte [Guia de Labels](./.github/LABELS.md) para entender a classificacao de triagem e prioridade.

### Enviando Pull Requests
1. Crie uma branch descritiva a partir da branch principal (`feat/...`, `fix/...`, `docs/...`, `chore/...`).
2. Mantenha alteracoes focadas e coesas; atualize documentacao e testes relacionados ao comportamento modificado.
3. Antes de abrir o PR, execute localmente e garanta aprovacao completa em:
   ```bash
   npm run lint
   npm test
   npm run test:coverage
   npm run audit:deps
   ```
4. Preencha integralmente o [template de Pull Request](./.github/PULL_REQUEST_TEMPLATE.md).
5. A revisao automatica segue as regras definidas em [CODEOWNERS](./.github/CODEOWNERS).

---

## 5. Relato de Vulnerabilidades de Seguranca

**Nao** abra issues publicas ou Pull Requests expondo vulnerabilidades de seguranca. Consulte a secao de relato em [SECURITY.md](./SECURITY.md) e utilize canal privado (como Security Advisories do GitHub quando publicado).
