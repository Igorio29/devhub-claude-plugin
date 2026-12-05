---
description: Faz o merge de um MR/PR
argument-hint: <projeto> <número>
---

Prepare o merge do MR/PR indicado em "$ARGUMENTS": busque os detalhes com `devhub_get_merge_request`, confira se está aberto, sem conflitos e com pipeline verde, e mostre um resumo. O merge é irreversível: só chame `devhub_merge` (com o SHA do head atual) depois que eu confirmar explicitamente.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
