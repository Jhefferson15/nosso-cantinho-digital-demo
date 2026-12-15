# Nosso Cantinho Digital (Versão Demo)

Aplicação web progressiva (PWA/SPA) feita em **JavaScript puro (Vanilla JS / ES Modules)**, HTML5 e CSS3 modular, sem frameworks, bundlers ou dependências externas.

Esta é a versão pública de demonstração do projeto: roda de forma estática com **dados 100% fictícios** salvos apenas no `localStorage` do navegador, sem backend, sem coleta de dados pessoais e sem autenticação real (acesso direto em `#/login` e opção **Restaurar dados demo** no painel **Demonstração**). O objetivo final declarado para o produto é evoluir para uma **página de casais plug and play**; no estado atual, este repositório entrega apenas a demonstração local offline-first.

## Capturas de tela

![Tela inicial em desktop mostrando saudação, tarefas de hoje, hábitos, planos e momentos recentes](docs/showcase/assets/desktop-home.png)
*Início (desktop): painel do dia com registros, hábitos, planos em andamento e momentos recentes.*

![Tela do Diário na aba Resumo com capa do mês de dezembro, finanças e hábitos do mês](docs/showcase/assets/desktop-diario-capa.png)
*Diário — Resumo e capa do mês: visão mensal com trilha de dias, nota adesiva, registros de hoje, finanças e hábitos.*

![Seção inferior da aba Resumo do Diário exibindo os cartões de Humor do mês e Gratidão de hoje](docs/assets/desktop-diario-humor-gratidao.webp)
*Diário — Humor e gratidão: calendário mensal de humor e cartão pautado de gratidão com edição em diálogo.*

![Tela de Momentos em desktop com grade de quatro cartões fotográficos e botão Novo momento](docs/showcase/assets/desktop-momentos.png)
*Momentos: grade responsiva com imagens editoriais locais, criação local e abertura no visualizador compartilhado.*

![Tela inicial em visualização mobile de 360 pixels com barra inferior de navegação e botão flutuante](docs/showcase/assets/mobile-home.png)
*Mobile (360px): barra superior compacta, cartões do dia, botão de adição rápida e navegação inferior com menu Mais.*

## Principais recursos

- **Início:** resumo interativo do dia com tarefas, hábitos, planos e momentos recentes.
- **Diário (Bullet Journal):** 6 abas (`Resumo` com capa do mês, humor e gratidão; `Registros`; `Futuro`; `Coleções`; `Hábitos`; `Finanças` com gráfico local em SVG).
- **Planos:** metas com etapas, barra de progresso e importação/exportação JSON validada.
- **Momentos e Galeria:** grades responsivas com upload local de imagem raster em Momentos e visualizador em tela cheia.
- **Áudios:** reprodução local de duas faixas sintéticas de demonstração.
- **PWA offline-first:** Service Worker, fallback offline, fila de sincronização local e telas responsivas (desktop, tablet e mobile).
- **Integrações:** catálogo conceitual marcado como `Em breve` (conectores externos desativados na demo).

## Como rodar localmente

Pré-requisito: **Node.js 20+** (usado apenas para servir arquivos estáticos e executar verificações; não há `node_modules`).

```bash
npm start
```

Depois, abra no navegador:

- Aplicação demo: `http://127.0.0.1:8080/`
- Vitrine estática: `http://127.0.0.1:8080/docs/showcase/`

## Testes e verificações

Toda a suíte usa recursos nativos do Node.js (`node:test`, `node:assert/strict` e `node --check`):

```bash
npm test               # Testes unitários, segurança, acessibilidade, PWA e servidor local
npm run lint           # Verificação de sintaxe JS e validade dos JSONs
npm run test:coverage  # Cobertura nativa (LCOV) e metas mínimas por camada
npm run audit:deps     # Auditoria de zero dependências externas e workflows
```

## Estrutura resumida

```text
nosso-cantinho-digital-demo/
├── index.html          # Shell principal da SPA e controles PWA
├── manifest.json       # Manifesto PWA com caminhos relativos
├── sw.js               # Service Worker (cache por tipo de recurso e offline)
├── offline.html        # Página de fallback offline
├── src/
│   ├── css/            # Tokens claro/escuro, layout e estilos dos módulos
│   ├── js/             # Núcleo puro (core/), repositórios, serviços, roteador e UI
│   └── pages/          # Fragmentos HTML das rotas e abas do Diário
├── assets/             # Fontes locais SIL OFL, ícones pen-24, áudios WAV e imagens WebP
├── docs/               # Documentação técnica, capturas e vitrine estática (docs/showcase/)
├── scripts/            # Servidor local, lint, cobertura, ícones e auditoria
└── tests/              # Suítes automatizadas em node:test
```

## Documentação

- [Vitrine estática (`docs/showcase/`)](./docs/showcase/README.md) — guia da vitrine ([index.html](./docs/showcase/index.html)) e futura publicação no GitHub Pages.
- [Estratégia de testes](./docs/TESTING.md) — organização das suítes e metas mínimas de cobertura.
- [Modelagem de ameaças](./docs/THREAT-MODEL.md) — fronteiras de confiança, matriz STRIDE e controles aplicados.
- [Decisões arquiteturais (ADRs)](./docs/adr/README.md) — registros de arquitetura do frontend e persistência.
- [Arquitetura técnica](./ARCHITECTURE.md) — camadas, roteamento por hash, PWA e trade-offs.
- [Política de segurança](./SECURITY.md) — CSP, sanitização, proteção contra XSS/DOM Clobbering e limites.
- [Guia de contribuição](./CONTRIBUTING.md), [Código de conduta](./CODE_OF_CONDUCT.md), [Changelog](./CHANGELOG.md) e [Procedência dos assets](./assets/ATTRIBUTION.md).

Licença [MIT](./LICENSE) — titular: Jhefferson.
