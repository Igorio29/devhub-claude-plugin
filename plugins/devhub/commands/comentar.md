---
description: Comenta em uma issue
argument-hint: <projeto> <número> <comentário>
---

Adicione um comentário na issue indicada em "$ARGUMENTS" com `devhub_comment_issue`. Mostre o texto final e peça confirmação antes de publicar.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
