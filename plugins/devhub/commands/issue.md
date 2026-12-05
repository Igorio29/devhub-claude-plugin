---
description: Mostra uma issue com comentários e MRs/PRs ligados
argument-hint: <projeto> <número>
---

Abra a issue indicada em "$ARGUMENTS" com `devhub_get_issue` e faça um resumo: o que pede, estado, labels, responsável, os pontos principais da discussão e os MRs/PRs ligados com seus estados.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
