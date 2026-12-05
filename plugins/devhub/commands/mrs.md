---
description: Lista merge requests / pull requests
argument-hint: <projeto> [aberto|merged|fechado|todos]
---

Liste os merge requests (GitLab) ou pull requests (GitHub) do projeto indicado em "$ARGUMENTS". O padrão é só os abertos. Mostre número, título, branch de origem → destino, autor e estado.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
