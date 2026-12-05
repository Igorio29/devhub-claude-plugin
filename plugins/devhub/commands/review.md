---
description: Code review de um MR/PR do DevHub
argument-hint: <projeto> <número do MR/PR> [foco]
---

Faça um code review do merge request (GitLab) ou pull request (GitHub) indicado em: "$ARGUMENTS". Se houver um foco depois do número (ex.: "segurança", "performance"), dê prioridade a ele.

## 1. Reúna o contexto

- Detalhes e diff: `devhub_get_merge_request` com `include_diff: true`. No GitLab o diff vem paginado: se a resposta indicar mais páginas, busque as seguintes com `devhub_request` (GET `/projects/{id}/merge-requests/{iid}/diffs`, query `page`).
- Commits da branch de origem (`devhub_list_commits` com `ref` = branch de origem) para entender a intenção.
- Issue ligada, se a descrição ou a branch citar uma (`devhub_get_issue`): confira se o MR/PR cumpre o que ela pede.
- Status do pipeline da branch de origem (`devhub_list_pipelines` com `branch`); se falhou, leia o log do job com `devhub_job_log`.
- Quando um trecho do diff não bastar para entender o código, leia o arquivo inteiro na branch de origem (`devhub_get_file` no GitLab, ou `devhub_list_files`).

## 2. Revise

Procure, nesta ordem de importância:
1. **Bugs e regressões**: lógica errada, casos não tratados, null/undefined, condições de corrida, quebra de contrato de API entre backend (Laravel) e frontend (React).
2. **Segurança**: autorização ausente em rotas e controllers, validação de entrada, SQL/XSS/injeção, segredos ou tokens no código, dados sensíveis em logs.
3. **Dados e migrations**: migrations irreversíveis ou destrutivas, índices, compatibilidade com dados existentes.
4. **Testes**: mudanças de comportamento sem teste correspondente.
5. **Manutenção**: duplicação, nomes confusos, complexidade desnecessária, código morto.

Aponte só problemas reais e verificados no diff: cite arquivo e linha, explique o impacto concreto e sugira a correção (com trecho de código quando ajudar). Não encha de comentários de estilo; agrupe os nitpicks em uma linha no final.

## 3. Entregue

Responda em português, neste formato:
- **Resumo**: o que o MR/PR faz, em 1–2 frases, e se cumpre a issue ligada.
- **Veredito**: Aprovar / Aprovar com ressalvas / Pedir mudanças, e o porquê.
- **Problemas**, do mais grave ao menos grave, cada um com severidade (🔴 bloqueante, 🟡 importante, 🔵 sugestão), `arquivo:linha`, explicação e correção.
- **Pipeline**: estado e, se falhou, a causa.

## 4. Publicar (só com confirmação)

Não publique nada sozinho. No fim, pergunte se devo publicar a review e mostre exatamente o que seria enviado:
- **GitHub**: uma review formal com `devhub_pr_review` (evento conforme o veredito, `commit_id` = SHA do head atual do PR) e, se pedido, comentários em linha com `devhub_commit_comments` no SHA do head.
- **GitLab**: comentários em linha no commit do head com `devhub_commit_comments` (`file_path`, `line_number`, `line_side`: `new` para linhas adicionadas, `old` para removidas; máx. 2000 caracteres cada), um por problema.

Use as ferramentas do servidor MCP `devhub` (nomes começando com `devhub_`), que operam o DevHub em **produção**. O projeto pode vir como nome ou ID: se vier como nome, descubra o ID com `devhub_list_projects` (parâmetro `search`). Se o provedor não for dito, assuma GitLab; use GitHub se o projeto não existir no GitLab ou se o usuário disser. Se uma chamada responder 401 dizendo que o provedor recusou, explique que é preciso fazer login de novo no DevHub pelo navegador.
