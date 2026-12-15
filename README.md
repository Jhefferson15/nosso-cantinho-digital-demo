# Nosso Cantinho Digital (Versão de Demonstração)

Aplicação web progressiva (PWA) e Single Page Application (SPA) construída integralmente em **JavaScript puro (Vanilla JS / ES Modules)**, HTML5 e CSS3 modular, sem uso de frameworks ou bundlers.

Esta é a versão pública sanitizada de portfólio do projeto, preparada para execução estática (compatível inclusive com subdiretórios do GitHub Pages) e com dados de demonstração pré-carregados.

## Proposta de Valor

O projeto demonstra como estruturar uma aplicação frontend multi-módulo com experiência offline-first, roteamento client-side, persistência local e separação clara entre camadas de interface (DOM) e regras de negócio puras testáveis utilizando apenas recursos nativos da plataforma web e do Node.js.

## Aviso sobre Dados Fictícios

Todos os textos, registros financeiros, hábitos, metas, entradas de diário, faixas de áudio sintéticas e imagens editoriais locais presentes nesta versão são **100% fictícios**, criados exclusivamente para fins de demonstração.

- Não há backend remoto nem coleta de dados pessoais.
- As alterações realizadas pelo usuário ficam salvas apenas no `localStorage` do próprio navegador.
- A área de demonstração (painel discreto no rodapé da barra lateral no desktop ou no menu **Mais** / barra tablet) permite inspecionar sincronização, trocar o nome de exibição e restaurar os dados iniciais via **Restaurar dados demo**.
- A rota de entrada (`#/login`) opera em acesso direto de demonstração, sem senha ou autenticação real.

## Funcionalidades

- **Bullet Journal (Bujo):**
  - **Resumo (Dashboard):** resumo do dia com tarefas/eventos/notas interativos, hábitos de hoje, humor do mês (calendário visual e edição separada em diálogo/sheet), gratidão de hoje em folha pautada (3 linhas com edição em diálogo/sheet), planos e resumo financeiro do mês.
  - **Registros (Log Diário):** calendário mensal no desktop (ou faixa semanal retrátil no mobile) com adição rápida compartilhada.
  - **Registro Futuro:** lista contínua para os próximos 6 meses com salvamento automático e edição em diálogo.
  - **Coleções:** gerenciamento de listas temáticas em mestre-detalhe (1ª selecionada no desktop; bottom sheet no mobile).
  - **Hábitos e Finanças:** matriz mensal / faixa semanal com taxa de conclusão integrada em `Hábitos`, e saldo único + transações + gráfico comparativo de 6 meses integrado em `Finanças` (`graph.js`), ambos 100% locais em SVG/HTML/CSS.
- **Momentos:** grade responsiva de imagens com adição local via diálogo direto e abertura no visualizador de mídia compartilhado (`#media-viewer`).
- **Galeria:** grade de imagens editoriais locais em WebP integrada ao mesmo visualizador compartilhado em tela cheia.
- **Planos e Metas:** resumo compacto no topo, menu único de ações por plano, agrupamento de concluídos, diálogo de etapas com desfazer e exportação/importação JSON.
- **Reprodutor de Áudio:** lista limpa de faixas conectada aos áudios sintéticos locais de demonstração.
- **Integrações (Conceito Visual):** lista de conectores futuros com estado `Em breve` (`#/integrations` e `#/integracoes`), desativados no modo demonstração.
  - **PWA Offline-First Empresarial:**
    - Estratégias de cache particionadas por tipo de recurso (`ncd-precache-v16` isolado e protegido contra poda, `ncd-shell-v16`, `ncd-code-v16`, `ncd-pages-v16`, `ncd-assets-v16`, `ncd-runtime-v16`) com **Network-First** para navegação/dados, **Stale-While-Revalidate** para fragmentos HTML e código, e **Cache-First** com retenção para mídia e fontes locais.
    - Prompt de atualização controlado pelo usuário (`SKIP_WAITING`), prompt de instalação (`beforeinstallprompt`), página e respostas de fallback offline (`offline.html`, fragmentos e SVG placeholder).
    - Banner discreto para exceções (offline/falha de sincronização), indicador integrado ao menu lateral, fila de sincronização local persistente (`nossoSyncQueue`) com replay automático e modal de armazenamento.
    - Operação 100% local e sem CDNs externas: tipografia editorial local SIL OFL em WOFF2 (`Fraunces` e `Caveat` em `assets/fonts/` + fallback de sistema), tokens claro/escuro com terceira cor mostarda de lápis (`src/css/base/tokens.css`), texturas e doodles locais (`assets/img/textura/`, `assets/img/doodles/`), sistema de ícones autorais `pen-24` (`src/js/components/icons.js` e `assets/icons/ui/`), vinhetas de estado vazio (`src/js/components/art.js`) e gráficos locais em SVG/HTML/CSS.

## Arquitetura

A aplicação adota uma arquitetura modular sem etapas de build:

```text
nosso-cantinho-digital-demo/
├── .github/
│   ├── ISSUE_TEMPLATE/         # Formularios YAML de bug, melhoria e acessibilidade/docs
│   ├── workflows/              # CI (matriz Node), CodeQL, Dependency Review e Release dry-run
│   ├── CODEOWNERS              # Regras de revisao de codigo (@Jhefferson15)
│   ├── LABELS.md               # Documentacao completa da taxonomia de labels
│   ├── PULL_REQUEST_TEMPLATE.md
│   ├── dependabot.yml          # Atualizacao semanal de GitHub Actions e ecossistema npm
│   └── labels.json             # Catalogo estruturado de labels do repositorio
├── assets/
│   ├── audio/                  # Faixas sinteticas WAV locais para demonstracao
│   ├── fonts/                  # Fontes locais SIL OFL (Fraunces e Caveat WOFF2 + OFL.txt)
│   ├── icons/                  # Icones locais da PWA e sistema pen-24 (assets/icons/ui/)
│   ├── img/
│   │   ├── doodles/            # Doodles SVG em 1 cor aplicados via CSS mask-image
│   │   ├── galeria/            # Imagens editoriais WebP da galeria
│   │   ├── momentos/           # Imagens editoriais WebP dos cartoes de momentos
│   │   └── textura/            # Granulado leve de papel claro e escuro SVG
│   └── ATTRIBUTION.md          # Procedencia e licencas de midia, fontes e icones
├── docs/                       # Estrategia de testes, threat model e ADRs
├── scripts/
│   ├── audit-dependencies.js   # Auditoria local de CDNs, zero deps e workflows
│   ├── build-icons.js          # Gerador puro Node dos SVGs monocromaticos de assets/icons/ui/
│   ├── coverage.js             # Relatorio de cobertura nativo e metas minimas
│   ├── lint.js                 # Verificacao de sintaxe (node --check) e arquivos JSON
│   └── serve.js                # Servidor HTTP estatico local sem dependencias
├── src/
│   ├── css/                    # Estilos globais, componentes e modulos do Bujo
│   ├── js/
│   │   ├── bujo/               # Controladores de interface de cada modulo do Bujo
│   │   ├── components/         # Controladores de planos, diario, galeria, audio e entrada demo
│   │   ├── core/               # Regras de negocio puras e testaveis (sem DOM)
│   │   ├── moments/            # Servico de momentos, grade responsiva e modal local
│   │   ├── router/             # Roteador hash-based e utilitarios de normalizacao
│   │   ├── services/           # Seed ficticio, reset de demo e registro do Service Worker
│   │   └── app.js              # Ponto de entrada da aplicacao
│   └── pages/                  # Templates HTML carregados dinamicamente pelo roteador
├── tests/                      # Testes automatizados nativos com node:test
├── .editorconfig               # Padrao de codificacao, finais de linha e indentacao
├── .gitattributes              # Normalizacao LF e marcacao de arquivos textuais/binarios
├── CODE_OF_CONDUCT.md          # Codigo de conduta da comunidade
├── CONTRIBUTING.md             # Guia de contribuicao e verificacoes locais
├── index.html                  # Shell principal da SPA
├── offline.html                # Pagina completa de fallback offline
├── manifest.json               # Manifesto PWA com caminhos relativos
├── package.json                # Scripts de execucao, lint, auditoria e testes
├── sw.js                       # Service Worker com estrategias por tipo de recurso
└── LICENSE                     # Licenca MIT
```

### Roteamento e Compatibilidade com Subdiretórios

O roteador (`src/js/router/router.js` e `src/js/router/route-utils.js`) utiliza rotas baseadas em hash (`#/`, `#/momentos`, `#/galeria`, `#/planos`, `#/journal`, `#/audios`, `#/integrations`, `#/login`) e todos os assets, manifesto e Service Worker usam caminhos relativos (`./`). Isso permite apresentar o projeto em vitrine estática (como `https://usuario.github.io/repositorio/`, quando publicado como showcase) ou localmente na raiz.

## Como Executar Localmente

Pré-requisito: **Node.js 20+** (utilizado apenas para o servidor estático local, lint e testes; o frontend roda diretamente no navegador sem instalação de pacotes externos).

1. Na raiz do projeto, inicie o servidor estático embutido:
   ```bash
   npm start
   ```
2. Acesse no navegador:
   ```text
   http://127.0.0.1:8080
   ```

Opcionalmente, qualquer servidor HTTP estático (como Python `http.server` ou extensão Live Server) pode servir a raiz do projeto.

## Como Rodar Testes e Verificação

Os testes e verificações utilizam exclusivamente recursos nativos do Node.js (`node:test`, `node:assert/strict` e `node --check`), sem `node_modules`:

- **Executar todos os testes unitários e de integridade:**
  ```bash
  npm test
  ```
- **Executar relatório de cobertura nativo (LCOV + tabela) e validar metas mínimas:**
  ```bash
  npm run test:coverage
  ```
- **Executar verificação de sintaxe JS e validade de JSON:**
  ```bash
  npm run lint
  ```
- **Executar auditoria local de dependências, CDNs e workflows:**
  ```bash
  npm run audit:deps
  ```

## Vitrine Estática e Separação de Ambientes

- A pasta [docs/showcase/](./docs/showcase/index.html) contém uma página estática de apresentação (**vitrine**) alinhada aos tokens do redesign atual, destinada a apresentar proposta, funcionalidades, arquitetura, capturas reais da interface (`docs/showcase/assets/`) e assets locais existentes, stack, testes, roadmap e aviso de dados fictícios quando o GitHub Pages for ativado no futuro.
- O GitHub Pages **ainda não está ativado** e, quando existir, servirá apenas a vitrine (não a aplicação como produto). Para rodar a aplicação localmente, utilize `npm start` na raiz (`http://127.0.0.1:8080/`) e acesse a vitrine em `http://127.0.0.1:8080/docs/showcase/`.
- Consulte [docs/showcase/README.md](./docs/showcase/README.md) para detalhes sobre o futuro empacotamento da vitrine e onde a aplicação rodaria separadamente.

## Documentação Adicional

- [Vitrine Estática e Guia de Publicação](./docs/showcase/README.md): apresentação do projeto em `docs/showcase/`, fluxo futuro de GitHub Pages e execução separada da aplicação.
- [Arquitetura e Decisões Técnicas](./ARCHITECTURE.md): detalhamento das camadas da SPA Vanilla JS, roteamento por hash, estratégia offline-first/PWA, acessibilidade, dependências externas conhecidas e trade-offs.
- [Política de Segurança](./SECURITY.md): controles implementados (CSP, proteção contra XSS/DOM Clobbering, limites de importação JSON e sanitização de URLs).
- [Threat Model](./docs/THREAT-MODEL.md): modelagem de ameaças, fronteiras de confiança, matriz STRIDE e riscos residuais da demonstração.
- [Estratégia de Testes e Cobertura](./docs/TESTING.md): organização das suítes, testes de propriedade/fuzzing, regressão, cobertura nativa em Node.js e metas mínimas documentadas.
- [Guia de Contribuição](./CONTRIBUTING.md): regras de estilo, privacidade, zero emojis e fluxo de PRs.
- [Código de Conduta](./CODE_OF_CONDUCT.md): padrões de convivência e moderação da comunidade.
- [Labels do Repositório](./.github/LABELS.md): taxonomia de classificação de issues, templates e Dependabot.
- [Registro de Alterações](./CHANGELOG.md): resumo das funcionalidades, melhorias de acessibilidade, sanitização e testes implementados.

## Licença

Este projeto está licenciado sob a **Licença MIT**. Consulte o arquivo [LICENSE](./LICENSE) para mais detalhes.

Titular: Jhefferson.
