# Rastreabilidade — casos manuais de backend

Os casos são implementados na coleção [loan-api.postman_collection.json](./postman/loan-api.postman_collection.json), executada pelo Newman contra a API real por HTTP e um banco SQLite isolado em diretório temporário. A suíte cobre somente os casos de backend documentados no Plano de Teste da Entrega 1.

| Caso manual                                                   | Teste Newman                                                                                  |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| CT-01 — Criar empréstimo válido                               | `[API-CT-01] cria empréstimo válido`; confirma na listagem e consulta detalhes                |
| CT-02 — Rejeitar RG com caracteres especiais                  | `[API-CT-02] rejeita RG com caracteres especiais`                                             |
| CT-03 — Rejeitar CPF matematicamente inválido                 | `[API-CT-03] rejeita CPF matematicamente inválido`                                            |
| CT-04 — Rejeitar texto na taxa de juros                       | `[API-CT-04] rejeita texto no campo numérico da taxa de juros`                                |
| CT-05 — Rejeitar texto no valor principal                     | `[API-CT-05] rejeita texto no campo numérico do valor principal`                              |
| CT-06 — Rejeitar data abaixo do prazo mínimo                  | `[API-CT-06] rejeita data de pagamento abaixo de um mês`                                      |
| CT-07 — Aceitar data no prazo mínimo                          | `[API-CT-07] aceita data de pagamento exatamente um mês à frente`                             |
| CT-08 — Aceitar data acima do prazo mínimo                    | `[API-CT-08] aceita data de pagamento acima de um mês`                                        |
| CT-09 — Aceitar juros 99,99%                                  | `[API-CT-09] aceita taxa de juros 0,01% abaixo do máximo`                                     |
| CT-10 — Aceitar juros 100%                                    | `[API-CT-10] aceita taxa de juros no limite máximo de 100%`                                   |
| CT-11 — Rejeitar juros 100,01%                                | `[API-CT-11] rejeita taxa de juros acima de 100%`                                             |
| CT-12 — Rejeitar juros -0,01%                                 | `[API-CT-12] rejeita taxa de juros abaixo de 0%`                                              |
| CT-13 — Aceitar juros 0%                                      | `[API-CT-13] aceita taxa de juros no limite mínimo de 0%`                                     |
| CT-14 — Aceitar juros 0,01%                                   | `[API-CT-14] aceita taxa de juros 0,01% acima do mínimo`                                      |
| CT-15 — Marcar empréstimo pendente vencido como atrasado      | `[API-CT-15] marca empréstimos pendentes vencidos como atrasados`; confirma o empréstimo      |
| CT-16 — Não marcar empréstimo concluído vencido como atrasado | `[API-CT-16] marca empréstimo concluído vencido como não atrasado`; confirma contagem         |
| CT-17 — Não marcar empréstimo cancelado como atrasado         | `[API-CT-17] cancela empréstimo pendente vencido`; confirma contagem                          |
| CT-18 — Não marcar empréstimo futuro como atrasado            | `[API-CT-18] não marca como atrasado empréstimo com vencimento futuro`; confirma o empréstimo |

Operações exercitadas: `POST /auth/login`, `POST /loans`, `GET /loans`, `GET /loans/:id`, `PATCH /loans/:id/status`, `POST /loans/:id/cancel` e `GET /dashboard/summary`.

## Execução e situação

Execute `npm test --workspace apps/api`. O runner executa cada CT em um banco SQLite temporário próprio, com API e autenticação preparadas para aquele caso; os dados e alterações de um CT não afetam os demais. Os casos com várias requisições mantêm a sequência necessária dentro do próprio fluxo. O relatório JSON por caso é salvo em `apps/api/api-test.log`; um resumo com data, totais e falhas é acrescentado a `apps/api/api-test-history.log`. Ambos são ignorados pelo Git. Quatro empréstimos de fixture (três vencidos e um futuro) são criados novamente para cada caso.

Na validação atual, 40 de 42 asserções passaram. CT-03 recebe `201` para um CPF matematicamente inválido e CT-06 recebe `201` para uma data abaixo de um mês; esses dois resultados permanecem como falhas para expor a divergência com os casos manuais. CT-11 e CT-12 verificam rejeição (`400`) e uma mensagem de erro não vazia, sem depender de texto exato. O código de `src` não foi alterado.
