# Matriz de rastreabilidade — fluxos de UI

Os testes Playwright percorrem jornadas de usuário no navegador. As chamadas HTTP são simuladas para validar a interação entre as telas e as respostas exibidas, sem testar as regras internas da API.

| Teste automatizado                         | Jornada/resultado esperado                                                                | Relação com os casos manuais da Entrega 1                                                                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| UI-FLOW-01 — login e acesso ao dashboard   | Credenciais válidas levam ao dashboard com o usuário autenticado.                         | Indireta: CT-01 a CT-18 exigem autenticação para operar a API; este teste verifica somente o login e o acesso ao dashboard. |
| UI-NEG-01 — login inválido                 | Credenciais inválidas mostram erro e mantêm o usuário na tela de login.                   | Sem caso manual equivalente no plano.                                                                                       |
| UI-FLOW-02 — cadastro de parceiro          | Após login, o parceiro é cadastrado e aparece na lista.                                   | Indireta: CT-01 envolve associar um parceiro ao empréstimo; este teste cobre o cadastro, não as regras de distribuição.     |
| UI-NEG-02 — cadastro de parceiro vazio     | Exibe validação do nome obrigatório e não envia a requisição.                             | Sem caso manual equivalente no plano.                                                                                       |
| UI-FLOW-03 — cadastro de empréstimo válido | Após login, preenche o formulário, associa um parceiro, envia e vê o empréstimo na lista. | Direta: CT-01 — Criar empréstimo válido.                                                                                    |
| UI-NEG-03 — empréstimo incompleto          | Exibe validações dos campos obrigatórios e não envia a requisição.                        | Cenário negativo de UI; não corresponde a um CT manual específico.                                                          |

As relações indiretas indicam pré-requisitos ou etapas relacionadas, não cobertura das regras do backend. A [matriz da API](../../api/tests/MATRIZ_RASTREABILIDADE_API.md) mantém o vínculo individual de CT-01 a CT-18 com os testes Newman.

## Execução

Na raiz do repositório, execute `npm run test:e2e --workspace apps/web`. Os testes de UI usam respostas HTTP simuladas e não substituem a suíte de API.
