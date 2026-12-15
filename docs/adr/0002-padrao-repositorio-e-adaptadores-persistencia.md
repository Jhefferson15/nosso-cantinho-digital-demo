# ADR 0002: Padrão Repositório e adaptadores de persistência desacoplados

- **Status:** Aceito
- **Data:** 2026-12-14
- **Contexto:** Chamadas diretas a `localStorage` e `readOrSeedStorage` estavam espalhadas entre camada de serviço (`demo-seed.js`, `moments-service.js`) e controladores de interface (`journal.js`, `plans.js`, `login.js`). Além do acoplamento ao navegador, falhas de gravação (como cota excedida) podiam gerar exceções não tratadas e objetos retornados podiam ser mutados por referência antes da gravação.

## Decisão

Introduzir a camada de repositórios em `src/js/repositories/` com portas e adaptadores claros:

1. **`src/js/repositories/storage-repository.js`:**
   - Define o contrato `StorageDriver` (`getItem`, `setItem`, `removeItem`) com adaptadores intercambiáveis: `createBrowserStorageDriver` e `createMemoryStorageDriver`.
   - Implementa `createEntityRepository({ key, driver, seedFactory, validate, sanitize, clone })` expondo contrato explícito (`exists`, `load`, `read`, `save`, `write`, `reset`).
   - Garante isolamento por clonagem (`deepClone`), validação de schema, sanitização de registros e recuperação automática de dados corrompidos usando `seedFactory`.
   - Captura falhas de leitura/escrita e retorna resultados tipados (`okResult` / `failResult` com `AppError`).
2. **`src/js/repositories/app-repositories.js` (`createAppRepositories`):**
   - Instancia e coordena os repositórios de domínio (`bujo`, `plans`, `moments`) e operações agregadas (`loadAll`, `resetAll`).
3. **Compatibilidade com `src/js/services/demo-seed.js`:**
   - Mantém as assinaturas públicas existentes (`ensureDemoData`, `resetAllDemoData`, `readOrSeedStorage`) delegando a leitura e recuperação ao `createEntityRepository`.

## Alternativas Consideradas

- **Manter funções utilitárias globais em `demo-seed.js`:** descartada porque não encapsulava erros de escrita, não isolava referências por clone e mantinha a UI importando chaves e utilitários de storage diretamente.
- **Migrar imediatamente para `IndexedDB`:** descartada nesta etapa pelo custo assíncrono desnecessário para o volume fictício da demonstração; a abstração de repositório prepara essa troca futura com impacto mínimo.

## Consequências

- **Positivas:** nenhum controlador de UI (`bujo/*`, `components/*`, `moments/*`) acessa `localStorage` diretamente; testes de persistência rodam de forma determinística usando `createMemoryStorageDriver` (`tests/repository-layer.test.js`); falhas de cota ou JSON inválido são tratadas uniformemente.
- **Negativas / Trade-offs:** adiciona uma camada intermediária de serialização e clonagem em cada gravação.
