---
description: Cria uma issue
argument-hint: <projeto> <título> [descrição]
---

Crie uma issue a partir de: "$ARGUMENTS". Escreva um título claro e uma descrição em Markdown com contexto e critérios de aceite quando fizer sentido. Antes de criar, mostre o título, a descrição e os labels que vai usar e peça confirmação. Depois, informe o número da issue criada.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
