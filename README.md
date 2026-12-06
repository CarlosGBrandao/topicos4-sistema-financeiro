# Banco Amigão

[![Automated tests](https://github.com/CarlosGBrandao/topicos4-sistema-financeiro/actions/workflows/tests.yml/badge.svg)](https://github.com/CarlosGBrandao/topicos4-sistema-financeiro/actions/workflows/tests.yml)

Banco Amigão é um sistema full-stack de controle de empréstimos pensado para o CEO "Mago" administrar parceiros, clientes e operações de crédito com eficiência e carinho. O monorepo reúne frontend React e backend Express compartilhando padrões de qualidade, autenticação segura (JWT) e geração de documentos oficiais em PDF.

## Visão geral

- **Autenticação restrita** ao CEO (`admin@gmail.com` / `Senha@@`).
- **Dashboard analítico** com cartões estratégicos e gráficos anuais/mensais (principal x total com juros).
- **Gestão de parceiros** com busca inteligente, alternância de atividade, alertas para duplicidades e fluxo de criação/edição.
- **Operações de empréstimo** completas: filtros combinados, status editável, geração de contratos/declarações/nota promissória, cálculo automático de juros e atraso, cobrança via WhatsApp e histórico de ocorrências.
- **Documentos oficiais** (Contrato, Declaração de Dívida, Confissão de Dívida, Nota Promissória) gerados em PDF com layout caprichado e preenchimento dinâmico.
- **Seeds de dados** com CEO e parceiros iniciais (Vitor e Igor).

> _Sugestão:_ inclua capturas/gifs do Dashboard, listagem de parceiros e tela de empréstimos após executar o projeto localmente para documentação visual.

## Arquitetura do monorepo

```
.
├── apps
│   ├── api   # Node.js + Express + Prisma
│   └── web   # React + Vite + Tailwind CSS
├── README.md
└── README-RUN.md
```

### Backend (apps/api)

- Express, Prisma ORM (SQLite dev / PostgreSQL prod), validações com Zod.
- JWT + bcrypt, middleware de segurança e respostas padronizadas `{ data, error }`.
- Rotas para autenticação, dashboard, parceiros, empréstimos, ocorrências e PDFs.
- Seeds (`npm run db:seed`) geram CEO e parceiros Vitor/Igor.
- Testes de API automatizados com Postman/Newman, rastreados aos casos CT-01 a CT-18.

### Frontend (apps/web)

- React 18 com Vite, Tailwind, Radix UI, React Hook Form + Zod.
- Axios + interceptors para token JWT, armazenamento em `localStorage`.
- Tabelas responsivas, gráficos (Recharts), selects avançados (react-select) e máscaras amigáveis (react-currency-input-field, react-datepicker).
- Toasts contextuais, estados de loading/empty e UX mobile-first.
- Testes de interface automatizados com Playwright para login, cadastro de parceiro e empréstimo.

### Documentos e PDFs

- Modelos prontos com pdfmake (fonte Roboto) gerando quatro documentos oficiais.
- Endpoints extras: `/loans/:id/documents/confissao-divida` e `/loans/:id/documents/nota-promissoria` com preenchimento completo, testemunhas opcionais e formatos solicitados.

### Docker (opcional)

- `docker-compose.yml` sobe Postgres + API + Web configurados para produção containerizada.

## Testes automatizados

Instale as dependências na raiz do repositório, se ainda não estiverem instaladas:

```bash
npm run install:all
```

### Testes de UI (Playwright)

Execute na raiz:

```bash
npm run test:e2e --workspace apps/web
```

O Playwright inicia o servidor do frontend automaticamente. Os testes simulam as respostas da API e cobrem os fluxos de login, cadastro de parceiro e cadastro de empréstimo, incluindo cenários negativos. Se o Chromium ainda não estiver instalado, instale-o com:

```bash
npx playwright install chromium
```

O relatório JSON é salvo em `apps/web/test-results/ui-test-results.json`.

### Testes de API (Newman)

Execute na raiz:

```bash
npm test --workspace apps/api
```

O runner prepara um banco SQLite temporário e executa cada caso CT em isolamento; não é necessário iniciar a API ou preparar o banco de desenvolvimento manualmente. O relatório JSON fica em `apps/api/api-test.log` e o histórico resumido em `apps/api/api-test-history.log`.

## Extras

- **GitHub Actions:** o [workflow de testes](.github/workflows/tests.yml) executa as suítes de UI e API a cada push e pull request. O badge no topo deste README mostra o status da execução.

### Isolamento de dependências externas

Nos testes de UI, `mockApi` intercepta as chamadas `**/api/**` com o `page.route` do Playwright e responde com dados determinísticos usando `route.fulfill`. Assim, o frontend é testado sem depender do backend real ou do banco de dados; o mock também permite simular respostas negativas, como HTTP 401 no login. Chamadas de API não previstas pelo mock retornam 404.

Nos testes de API, a dependência de persistência também é isolada: o runner inicia a API real, mas cria um banco SQLite temporário e independente para cada CT, removendo-o ao final. O banco de desenvolvimento não é utilizado.

## Roadmap sugerido

1. Instalar dependências (`npm run install:all`).
2. Preparar banco (`npm run db:push` + `npm run db:seed`).
3. Rodar em desenvolvimento (`npm run dev`) e acessar `http://localhost:5173`.
4. Registrar operações, gerar PDFs e cobrar clientes com um clique.

## Créditos

Projeto criado com dedicação para o CEO Mago e sua equipe de parceiros do Banco Amigão. 💚
