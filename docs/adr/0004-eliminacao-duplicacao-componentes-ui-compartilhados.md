# ADR 0004: Unificação de padrões de UI compartilhados entre Bujo, Components e Moments

- **Status:** Aceito
- **Data:** 2026-12-14
- **Contexto:** Diversos módulos de interface repetiam exatamente os mesmos mecanismos: controle de abas WAI-ARIA (`journal.js`, `moments.js`, `tabs.js`), navegação mensal (`bujo/log.js`, `bujo/habits.js`, `bujo/finances.js`), listas e formulários de registro diário (`bujo/dashboard.js`, `bujo/log.js`), abertura/fechamento de modais por backdrop e botão de fechar (`plans.js`, `gallery.js`, `moments/modal.js`), barras de progresso (`dashboard.js`, `plans.js`) e sanitização repetida de URLs de mídia (`gallery.js`, `swipe-view.js`, `gallery-view.js`, `moments-service.js`).

## Decisão

Extrair componentes e utilitários reutilizáveis sem frameworks para eliminar a duplicação mantendo fidelidade visual e acessibilidade:

1. **`src/js/components/tabs.js` (`createTabController`):** unifica seleção por clique, navegação circular por teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`, `Enter`, `Espaco`) e atributos `aria-selected`, `tabindex` e `hidden` em `tabs.js`, `journal.js` e `moments.js`.
2. **`src/js/components/modal-a11y.js` (`createModalController`):** incorpora suporte opcional a `closeButton`, `closeOnBackdrop`, `openClass` e `hiddenClass`, removendo código repetido em `plans.js`, `gallery.js` e `moments/modal.js`.
3. **`src/js/components/ui-shared.js`:** centraliza `formatMonthYearLabel`, `createMonthNavigator`, `createProgressBar`, `updateProgressBar`, `createSafeMediaImage`, `renderDailyLogList` e `bindDailyLogInteractions`.
4. **`src/js/core/sanitize-logic.js` (`sanitizeMediaUrl`):** consolida a política de validação de URLs de imagem utilizada por galeria e momentos.

## Alternativas Consideradas

- **Criar Web Components completos (Shadow DOM) para todos os widgets:** descartada porque exigiria reestruturar os templates HTML e seletores CSS modulares já consolidados em `src/css/` e `src/pages/`.

## Consequências

- **Positivas:** redução expressiva de código duplicado; comportamento de teclado e ARIA garantido em ponto único; menor risco de regressão entre submódulos.
- **Negativas / Trade-offs:** componentes compartilham contratos de opções que precisam permanecer retrocompatíveis com os templates HTML existentes.
