# ADR 0001: Camada de estado previsível em Vanilla JS sem frameworks

- **Status:** Aceito
- **Data:** 2026-12-14
- **Contexto:** Os módulos de interface (`src/js/bujo/*`, `src/js/components/plans.js`, `src/js/components/login.js` e `src/js/moments/*`) mantinham cópias mutáveis do estado da aplicação em memória, alteravam objetos diretamente e sincronizavam atualizações pontuais por eventos globais ad-hoc (`CustomEvent('momentsUpdated')`) ou recargas completas de tela.

## Decisão

Adotar uma camada de estado previsível e unidirecional em JavaScript puro sem dependências externas:

1. **`src/js/core/store.js` (`createStore`, `combineReducers`, `deepClone`):**
   - Mantém fonte única de verdade com estado hidratado para os domínios `bujo`, `plans`, `moments` e `meta`.
   - Exige que toda alteração passe por `dispatch(action)` e reducers puros (`src/js/core/app-reducer.js`, `bujoReducer`, `plansReducer`, `momentsReducer`).
   - Expõe `subscribe(listener, { signal })` e `select(selector, listener, { signal, equalityFn })` integrados a `AbortSignal` para limpeza automática no ciclo de vida das rotas.
   - Isola falhas de listeners e impede dispatches reentrantes.
2. **`src/js/services/app-store.js` (`createAppStateContainer`, `appState`):**
   - Orquestra o store com os repositórios de persistência.
   - Executa rollback automático da fatia no store caso a gravação no repositório falhe (por exemplo, `QuotaExceededError`), mantendo estado em memória e persistência consistentes.
3. **Serviços de aplicação (`bujo-service.js`, `plans-service.js`, `moments-service.js`):**
   - Validam regras de domínio antes de despachar ações e expõem assinaturas reativas para a UI, eliminando mutações diretas e `CustomEvent` ad-hoc.

## Alternativas Consideradas

- **Adoção de biblioteca externa (Redux/Zustand/Signals):** descartada pela restrição de manter Vanilla JS puro, zero dependências de runtime e zero etapa de build.
- **Event bus global livre (`EventTarget` com objetos mutáveis):** descartada por não garantir imutabilidade, histórico de transições nem rollback consistente em falhas de persistência.

## Consequências

- **Positivas:** fluxo de dados previsível e rastreável; regras de transição testáveis em Node.js sem DOM (`tests/store-and-reducers.test.js` e `tests/services-layer.test.js`); fim do acoplamento entre submódulos `bujo/*` e `components/journal.js`.
- **Negativas / Trade-offs:** exige disciplina para adicionar novas mutações via ações e reducers puros, além de clonagem estrutural em operações de leitura/gravação.
