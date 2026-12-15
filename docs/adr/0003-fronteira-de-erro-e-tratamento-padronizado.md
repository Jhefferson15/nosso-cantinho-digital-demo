# ADR 0003: Fronteira de erro na UI e catálogo padronizado de erros

- **Status:** Aceito
- **Data:** 2026-12-14
- **Contexto:** O tratamento de erros estava fragmentado entre blocos `try/catch` isolados, retornos `null`, mensagens ad-hoc no roteador (`renderRouteErrorFallback`) e cartões simples no `journal.js` (`renderBujoStatusCard`). Erros assíncronos em `FileReader`, falhas de inicialização de submódulos ou rejeições globais não possuíam fronteira padronizada nem opções consistentes de recuperação.

## Decisão

Padronizar o modelo de erros no domínio e criar fronteiras de erro acessíveis na interface:

1. **`src/js/core/errors.js`:**
   - Define o enum congelado `ERROR_CODES` (`VALIDATION_ERROR`, `STORAGE_READ_ERROR`, `STORAGE_WRITE_ERROR`, `CORRUPTED_DATA_ERROR`, `NETWORK_ERROR`, `NOT_FOUND_ERROR`, `MODULE_LOAD_ERROR`, `STATE_ERROR`, `UNEXPECTED_ERROR`) e o catálogo consistente `ERROR_MESSAGES` em português, sem vazar detalhes internos ou dados pessoais.
   - Define `AppError`, `normalizeError` (incluindo detecção automática de `QuotaExceededError` e `SyntaxError`), `toUserErrorMessage`, `okResult` e `failResult`.
2. **`src/js/components/error-boundary.js`:**
   - Implementa `createErrorBoundary` com `run`, `runAsync`, `renderFallback` e `reportError`.
   - Renderiza cartão acessível com `role="alert"`, código de referência, mensagem padronizada e ações de recuperação (`Tentar novamente`, `Restaurar dados demo` e `Voltar ao início`), descartando o escopo de listeners do módulo com falha para evitar vazamentos.
   - Implementa `installGlobalErrorBoundary` para interceptar eventos `error` e `unhandledrejection` na janela.
3. **Integração em cascata:**
   - `app.js` instala a fronteira global.
   - `router.js` protege carregamento de template e execução de `route.init` em escopo isolado.
   - `journal.js` e `moments.js` protegem submódulos específicos permitindo recuperação granular sem recarregar a página inteira.

## Alternativas Consideradas

- **Exibir apenas toasts de erro genéricos no roteador:** descartada porque deixa o usuário diante de um container vazio quando um módulo falha na renderização inicial.
- **Usar `window.alert` ou redirecionamento forçado para `#/`:** descartada por violar acessibilidade, interromper o fluxo de recuperação contextual e perder o ponto de tentativa.

## Consequências

- **Positivas:** mensagens consistentes em toda a aplicação; degradação graciosa com botões de recuperação acessíveis; logs estruturados preservados via `logger.js`; cobertura em `tests/error-boundary-and-ui.test.js`.
- **Negativas / Trade-offs:** exige que fluxos assíncronos ou handlers de erro utilizem `AppError` / `failResult` ou passem pela fronteira para aproveitar a normalização completa.
