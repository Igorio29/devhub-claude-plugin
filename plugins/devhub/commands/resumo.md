---
description: Resumo do que precisa da sua atenção
---

Monte um resumo do meu dia no DevHub com `devhub_dashboard` e, se precisar, `devhub_request` em `/dashboard/attention-items` e `/dashboard/owned-open-merges`: MRs meus abertos, itens que pedem atenção e atividade recente. Seja curto e priorize o que exige ação.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
