# Sistema de Votação Eletrônica do Grêmio Estudantil

Projeto baseado no documento de TCC enviado. Tecnologias: HTML, CSS, JavaScript, Supabase (Auth + PostgreSQL) e GitHub Pages.

## Arquivos
- `index.html`: telas públicas, administrativas, votação e resultados.
- `style.css`: layout responsivo.
- `script.js`: autenticação, controle da urna e integração com o banco.
- `supabase_setup.sql`: tabelas, permissões e funções do banco.

## Para executar
1. Crie um projeto em https://supabase.com/.
2. Abra **SQL Editor** e execute todo o conteúdo de `supabase_setup.sql`.
3. Em **Authentication > Users**, crie o usuário do administrador com o e-mail administrativo já configurado no formulário e defina a senha diretamente no painel do Supabase.
4. Copie o UUID desse usuário e execute no SQL Editor:
   ```sql
   INSERT INTO public.administradores (user_id)
   VALUES ('COLE_AQUI_O_UUID_DO_ADMIN');
   ```
5. No Table Editor, cadastre as chapas e os RAs de teste (ex.: TESTE001, TESTE002). Em `eleitores`, deixe `ja_votou = false`.
6. Em `script.js`, substitua `COLE_AQUI_A_URL_DO_PROJETO` e `COLE_AQUI_A_CHAVE_PUBLICA` pela Project URL e pela chave pública/anon do Supabase. **Nunca use `service_role` ou chave secreta no navegador.**
7. Abra `index.html` com Live Server no VS Code.
8. Entre na área administrativa, faça login e clique em **Iniciar urna neste computador**.
9. Depois da eleição, clique em **Encerrar eleição**. A apuração ficará disponível na aba Resultados.

## Publicar no GitHub Pages
Envie os arquivos para um repositório GitHub. Em **Settings > Pages**, selecione a branch principal e a pasta `/ (root)`. Aguarde a publicação.

## Observações importantes
- O projeto limita a urna a uma sessão ativa por vez vinculada ao perfil do navegador. O identificador local não prova criptograficamente a identidade física do computador.
- O RA é digitado no navegador e usado para impedir voto duplicado; a tabela de votos não armazena o RA junto à escolha.
- Use apenas RAs fictícios em demonstrações públicas. Para uma eleição oficial, a escola precisa de validação de identidade, auditoria e avaliação de segurança adequadas.
- Desabilite o cadastro público de usuários no Supabase. Não publique senhas, credenciais administrativas ou chaves secretas.
