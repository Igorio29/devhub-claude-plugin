---
description: Abre um MR/PR
argument-hint: <projeto> <branch-origem> [branch-destino] [issue]
---

Abra um merge request (ou pull request no GitHub) a partir de: "$ARGUMENTS". Se o destino não for dito, use a branch padrão do projeto (`devhub_get_project`). Se uma issue for indicada, vincule-a. Escreva o título e a descrição a partir dos commits da branch (`devhub_list_commits`). Mostre tudo e peça confirmação antes de criar, depois informe o link/número.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
