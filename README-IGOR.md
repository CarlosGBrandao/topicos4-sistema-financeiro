# Guia de Seed do Igor

Para que o usuário Igor seja criado apenas quando você executar a seed manualmente, siga os passos abaixo dentro do diretório `apps/api`:

1. Certifique-se de que as variáveis de ambiente do banco de dados estejam configuradas.
2. Execute as migrations ou `prisma db push` para garantir que o banco esteja atualizado.
3. Rode o script de seed manualmente com:
   ```bash
   npm run db:seed
   ```
4. O script usa `upsert`, então pode ser executado quantas vezes for necessário sem duplicar os registros. Igor só aparecerá no sistema após essa execução.

> Observação: Se o servidor estiver rodando enquanto você executa a seed, basta recarregar a aplicação após o comando para visualizar o Igor entre os CEOs.
