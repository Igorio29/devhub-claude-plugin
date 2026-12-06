---
description: Lista issues de um projeto, ou as suas em todos os projetos
argument-hint: [projeto|minhas] [aberta|fechada|todas] [labels]
---

Liste as issues pedidas em: "$ARGUMENTS". O padrão é só as abertas. Mostre número, título, labels e responsável em uma tabela, mais recentes primeiro.

- Sem projeto, ou com "minhas"/"meu nome"/"atribuídas a mim": use `devhub_my_issues` (issues atribuídas a você em todos os projetos GitLab) e mostre uma tabela por projeto.
- Com projeto: use `devhub_list_issues`, que já devolve campos resumidos (sem descrição). Se pedir só as suas nesse projeto, passe `assignee: "me"`; para buscar por texto no título, use `search`. Só use `full: true` se precisar da descrição, e para uma issue específica prefira `devhub_get_issue`.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
