# Como rodar o Banco Amigão

## Pré-requisitos

- Node.js 20+
- npm 9+
- Docker e Docker Compose (opcional para ambiente containerizado)

## Variáveis de ambiente

Crie o arquivo `apps/api/.env` a partir do exemplo:

```
cp apps/api/.env.example apps/api/.env
```

Valores padrão (desenvolvimento):

```
DATABASE_PROVIDER="sqlite"
DATABASE_URL="file:./dev.db"
JWT_SECRET="sua_chave_segura_aqui"
DOCUMENT_CITY="Manaus"
CREDITOR_NAME="Banco Amigão"
```

Produção (PostgreSQL):

```
DATABASE_PROVIDER="postgresql"
DATABASE_URL="postgresql://usuario:senha@host:5432/amigao"
```

## Instalação

> ⚠️ Ambientes sem acesso externo ao npm podem exigir proxy ou mirror (o comando abaixo tenta baixar todas as dependências).

```
npm run install:all
```

## Banco de dados (Prisma)

Aplicar schema e popular seeds:

```
npm run db:push
npm run db:seed
```

## Desenvolvimento

```
npm run dev
```

- API: http://localhost:4000
- Web: http://localhost:5173

## Build

```
npm run build:all
npm run start:api
```

## Testes

Backend (serviços de cálculo):

```
npm run test --workspace apps/api
```

## Docker (opcional)

```
docker-compose up -d
```

Serviços expostos:

- Postgres: 5432
- API: 4000
- Web: 5173

## Credenciais

- Email: `rick.brandao@icloud.com`
- Senha: `Senha2020@@`
