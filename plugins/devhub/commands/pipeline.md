---
description: Status do pipeline e diagnóstico de falhas
argument-hint: <projeto> [branch]
---

Veja o pipeline mais recente do projeto (e branch, se houver) indicado em "$ARGUMENTS" com `devhub_list_pipelines` e `devhub_get_pipeline`. Se algum job falhou, leia o log com `devhub_job_log` e explique a causa provável e como corrigir. Não reexecute nada sem confirmação.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador. Responda em português.
