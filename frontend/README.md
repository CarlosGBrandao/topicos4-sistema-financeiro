# Amigão Bank • Central de Autenticação Blindada

Uma experiência de login premium feita sob medida para quem não aceita falhas na segurança. Este front-end conversa com a API Node.js incluída no diretório `../backend` e entrega um painel elegante, com MFA, monitoramento de eventos e animações que combinam com o estilo de um agiota visionário.

## ✨ O que você encontra aqui

- Interface glassmorphism responsiva com animação aurora
- Fluxo completo de login, cadastro, troca de senha e logout
- Multi-factor authentication (TOTP) com códigos de backup
- Linha do tempo de eventos de segurança (logins, trocas de senha etc.)
- Sistema de toasts e modais para feedback instantâneo

## 🚀 Como colocar tudo para rodar

### 1. Backend (API segura)

1. Abra um terminal na raiz do projeto e vá para a pasta do backend:
   ```bash
   cd backend
   ```
2. Crie um arquivo `.env` com base no modelo:
   ```bash
   cp .env.example .env
   ```
   Ajuste os segredos (`ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`) antes de subir em produção.
3. Inicie a API (porta padrão `4000`):
   ```bash
   node src/server.js
   ```

> A API usa somente módulos nativos do Node.js (sem dependências externas), então basta ter Node 20+ instalado.

### 2. Front-end (painel de controle)

1. Em outro terminal, acesse a pasta do front-end:
   ```bash
   cd frontend
   ```
2. Sirva os arquivos estáticos. Qualquer servidor HTTP simples funciona. Exemplos:
   ```bash
   # Usando o Python 3
   python -m http.server 5173

   # ou usando o Node 18+ (sem instalar nada global)
   npx --yes serve .
   ```
3. Abra o navegador em [http://localhost:5173](http://localhost:5173) e aproveite.

> Se a sua API estiver em outra origem, atualize o atributo `data-api-base-url` no `<body>` do `index.html` (ou ajuste a variável `API_BASE_URL` em `app.js`).

## 🔐 Dicas de uso

- Ative a MFA logo após o primeiro login e salve os códigos de backup em local seguro.
- Use senhas com mais de 12 caracteres (o sistema obriga o padrão forte).
- A linha do tempo mostra rapidamente qualquer tentativa suspeita de acesso.

## 🧱 Estrutura rápida

```
frontend/
├── index.html      # Layout principal
├── styles.css      # Tema glassmorphism + responsividade
├── app.js          # Lógica de autenticação e UI
└── README.md       # Este guia
```

Divirta-se administrando seus contratos com a segurança que o Amigão Bank oferece! 💼
