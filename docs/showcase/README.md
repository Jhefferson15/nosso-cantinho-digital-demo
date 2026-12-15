# Vitrine Estática do Projeto (`docs/showcase/`)

Esta pasta contém a página estática de apresentação (**vitrine**) do **Nosso Cantinho Digital (Versão Demo)**, alinhada visual e tecnicamente ao redesign "Caderno de ateliê" implementado na aplicação.

> **Aviso de escopo e status:** Este repositório encontra-se em cópia limpa local **antes da publicação**. Nenhum commit remoto foi enviado, nenhum remoto foi configurado e o **GitHub Pages permanece desativado**.

---

## 1. Papel da Vitrine vs. Papel da Aplicação

| Aspecto | Vitrine (`docs/showcase/`) | Aplicação Demo (`index.html` + `src/`) |
| --- | --- | --- |
| **Objetivo** | Apresentar proposta, funcionalidades, capturas reais do redesign, arquitetura, stack, qualidade, roadmap e aviso de dados fictícios | Executar a SPA/PWA interativa (Início, Bullet Journal, Momentos, Galeria, Planos, Áudios e Integrações conceituais) |
| **Finalidade no GitHub Pages (futuro)** | **Sim** — o Pages servirá exclusivamente esta vitrine de apresentação | **Não** — o Pages não deve ser usado para operar a aplicação como produto |
| **Persistência / Estado** | Somente filtros visuais em memória e lightbox estático de capturas e assets locais | `localStorage` do navegador com dados 100% fictícios, fila offline e restauração via botão **Restaurar dados demo** |
| **Dependências Externas** | Zero CDNs (100% local: HTML, CSS com `tokens.css` e Vanilla JS sem frameworks) | Zero CDNs (100% local: fontes `Fraunces`/`Caveat` SIL OFL empacotadas localmente, ícones SVG `pen-24`, texturas/doodles locais, vinhetas `art.js`, gráficos SVG e `ALLOWED_EXTERNAL_URLS = []`) |

---

## 2. Conteúdo da Pasta `docs/showcase/`

- `index.html`: página estática semântica, acessível e responsiva (360px, 768px e 1440px+), com CSP restritiva, `<meta name="color-scheme" content="light dark">`, zero emojis, zero dados pessoais e importação direta dos tokens reais em `../../src/css/base/tokens.css`.
- `styles.css`: folha de estilos da vitrine usando exclusivamente os tokens semânticos do aplicativo redesenhado (claro e escuro), elevação por bordas, foco visível (`:focus-visible`), alvos de toque `>= 44px` e suporte a `prefers-reduced-motion` e `forced-colors`.
- `showcase.js`: Vanilla JS (ES Modules) para filtragem progressiva dos blocos de captura (`all`, `responsivo`, `bujo`, `momentos`, `galeria`, `planos`) e lightbox acessível (`Escape`, setas, contador, aprisionamento de `Tab`, bloqueio de rolagem do fundo e devolução de foco) com validação estrita de caminhos locais.
- `assets/`: 11 capturas reais do redesign otimizadas em PNG (`desktop-home.png`, `desktop-diario-capa.png`, `desktop-diario-habitos.png`, `desktop-diario-financas.png`, `desktop-momentos.png`, `desktop-galeria.png`, `desktop-planos.png`, `desktop-audios.png`, `tablet-home.png`, `mobile-home.png` e `mobile-planos.png`), além da referência aos ícones SVG/PNG e imagens editoriais WebP compartilhados em `../../assets/` (com procedência e licenças registradas em `../../assets/ATTRIBUTION.md`).
- `README.md`: este guia de operação, publicação futura e separação de ambientes.

---

## 3. Como Visualizar Localmente Agora

A partir da raiz do repositório (`nosso-cantinho-digital-demo/`), execute o servidor estático nativo sem dependências externas:

```bash
npm start
```

Depois, acesse os dois endereços separadamente no navegador:

- **Vitrine estática:** `http://127.0.0.1:8080/docs/showcase/`
- **Aplicação demo (execução local):** `http://127.0.0.1:8080/`

Para validar sintaxe, testes nativos, cobertura e auditoria de dependências:

```bash
npm run lint
npm test
npm run test:coverage
npm run audit:deps
```

> **Nota sobre caminhos relativos:** dentro do repositório, `docs/showcase/index.html` consome as capturas da vitrine em `./assets/`, os ícones e imagens compartilhados em `../../assets/` e os tokens do app em `../../src/css/base/tokens.css`, evitando duplicação de arquivos no controle de versão.

---

## 4. Como a Vitrine Será Publicada no Futuro (GitHub Pages)

Quando houver autorização explícita para publicar o repositório e ativar o GitHub Pages, **não** configure o Pages para servir a raiz `/` (que exporia a aplicação SPA `index.html` diretamente) nem apenas a pasta `/docs` bruta (pois `/assets/` e `/src/css/base/tokens.css` residem fora de `docs/showcase/`).

O procedimento recomendado para publicação futura é um workflow dedicado do **GitHub Actions** acionado após revisão:

1. **Pré-requisitos de governança antes da publicação:**
   - Criar o repositório remoto oficial e revisar `.github/CODEOWNERS` (mantido com `@Jhefferson15`).
   - Ativar proteção da branch principal exigindo aprovação nos workflows `CI`, `CodeQL` e `Dependency Review`.
   - Manter `.github/workflows/release.yml` em modo dry-run manual (`AUTO_PUBLISH_ENABLED: "false"`).
2. **Montagem do artefato estático exclusivo da vitrine (em job futuro de Pages):**
   - Criar um diretório temporário de staging (ex.: `_site/`).
   - Copiar `docs/showcase/index.html`, `docs/showcase/styles.css`, `docs/showcase/showcase.js`, `docs/showcase/README.md` e `docs/showcase/assets/` para `_site/` (mantendo `./assets/*.png` em `_site/assets/`).
   - Copiar `assets/` da raiz do repositório para `_site/assets/` (mesclando `icons/` e `img/` sem colisão com os PNGs de captura).
   - Copiar `src/css/base/tokens.css` para `_site/tokens.css`.
   - No `_site/index.html` gerado para o artefato, ajustar `../../assets/` para `./assets/`, `../../src/css/base/tokens.css` para `./tokens.css` e `./README.md` / `../../README.md` conforme a estrutura final do pacote (ou remover o link externo ao pacote).
   - Garantir que `src/js/`, `src/pages/`, `sw.js`, `manifest.json`, `offline.html` e `index.html` da raiz **não** sejam copiados para `_site/`.
3. **Envio controlado via Actions oficiais:**
   - Configurar `permissions` restritas apenas ao job de deploy (`pages: write`, `id-token: write`, `contents: read`).
   - Utilizar `actions/configure-pages`, `actions/upload-pages-artifact` (apontando para `_site/`) e `actions/deploy-pages` fixadas por versão/SHA e aprovadas na auditoria.

Dessa forma, a URL pública do GitHub Pages (por exemplo, `https://<usuario>.github.io/<repositorio>/`) exibirá **exclusivamente a vitrine estática** do projeto.

---

## 5. Onde a Aplicação Rodaria Separadamente

Como o GitHub Pages será restrito à vitrine estática, a aplicação SPA/PWA (`index.html`, `src/`, `manifest.json`, `offline.html`, `sw.js`, `assets/`) deve rodar separadamente conforme o contexto:

1. **Avaliação / Portfólio Local:**
   - Executada localmente por quem clonar o repositório usando `npm start` (`node scripts/serve.js`) ou qualquer servidor HTTP estático na raiz (`http://127.0.0.1:8080/`).
2. **Sandbox / Demonstração Hospedada Independente (caso publicada separadamente da vitrine):**
   - Em servidor HTTP dedicado (Nginx, Caddy ou container estático em subdomínio próprio de aplicação) configurado para entregar cabeçalhos completos de segurança (`Content-Security-Policy` com `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin` e `Referrer-Policy: no-referrer`).
3. **Evolução como Produto Real (futuro):**
   - Em infraestrutura própria de aplicação web + API backend autenticada e banco de dados dedicado (container/PaaS), com isolamento de dados por usuário, gerenciamento seguro de segredos fora do navegador e conectores reais substituindo os cartões conceituais de `#/integrations`.

---

## 6. Política de Dados Fictícios e Higiene

- Todos os exemplos exibidos na vitrine (capturas de tela, finanças, hábitos, planos, momentos, imagens WebP e áudios WAV) são **100% fictícios**.
- Nenhum dado pessoal, e-mail real, token ou emoji é permitido nos arquivos da vitrine.
- Os arquivos de `docs/showcase/` são verificados automaticamente por `npm run lint`, `npm test` (incluindo `tests/showcase.test.js`) e pela checagem de finais de linha `LF`.
