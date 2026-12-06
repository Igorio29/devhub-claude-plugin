# Plugin DevHub para o Claude Code

Use o [DevHub](https://apidevhub.nexztech.com.br) direto do Claude Code: projetos, issues, merge requests/pull requests,
pipelines e code review, no GitLab e no GitHub, sem abrir o navegador.

## Instalação

1. No Claude Code, adicione o catálogo e instale o plugin:

   ```
   /plugin marketplace add Igorio29/devhub-claude-plugin
   /plugin install devhub@devhub
   ```

2. No DevHub, abra **Meu perfil → Token para o Claude → Gerar token** e salve o token em `~/.devhub/token`.
   O próprio perfil mostra o comando pronto para o PowerShell. No macOS/Linux:

   ```bash
   mkdir -p ~/.devhub && printf '%s' 'SEU_TOKEN' > ~/.devhub/token && chmod 600 ~/.devhub/token
   ```

3. Abra uma nova sessão e digite `/devhub` para ver os comandos.

Requer Node.js 20 ou mais novo. Para atualizar: `/plugin marketplace update devhub`.

## Comandos

| Comando | O que faz |
| --- | --- |
| `/devhub:resumo` | O que precisa da sua atenção hoje |
| `/devhub:projetos [filtro]` | Lista seus projetos |
| `/devhub:issues [projeto\|minhas] [estado]` | Lista issues (padrão: abertas); sem projeto, as atribuídas a você em todos os projetos |
| `/devhub:issue <projeto> <nº>` | Resume uma issue, com comentários e MRs/PRs ligados |
| `/devhub:nova-issue <projeto> <texto>` | Cria uma issue (pede confirmação) |
| `/devhub:comentar <projeto> <nº> <texto>` | Comenta numa issue (pede confirmação) |
| `/devhub:mrs <projeto>` | Lista MRs/PRs |
| `/devhub:abrir-mr <projeto> <branch> [destino]` | Abre MR/PR com descrição feita a partir dos commits |
| `/devhub:review <projeto> <nº> [foco]` | Code review de um MR/PR; publica só com confirmação |
| `/devhub:pipeline <projeto> [branch]` | Status do último pipeline e diagnóstico de falhas |
| `/devhub:merge <projeto> <nº>` | Confere o MR/PR e faz o merge só após confirmação |

Também dá para pedir em linguagem natural; o Claude usa as mesmas ferramentas.

## Configuração

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `DEVHUB_TOKEN` | — | Token, em vez do arquivo |
| `DEVHUB_TOKEN_FILE` | `~/.devhub/token` | Outro caminho para o arquivo do token |
| `DEVHUB_API_URL` | `https://apidevhub.nexztech.com.br` | Outro backend (ex.: `http://localhost:8000`) |

O token vale 90 dias e pode ser revogado no perfil. Gerar um novo invalida o anterior.

As ferramentas usam o login do DevHub com o GitLab/GitHub. Se uma resposta disser que o provedor recusou o acesso,
entre de novo no DevHub pelo navegador.

## Desenvolvimento

```bash
npm install
npm run build   # gera plugins/devhub/dist/server.mjs (commitado, para o plugin rodar sem npm install)
```

O código do servidor MCP fica em `src/server.js`; os comandos, em `plugins/devhub/commands/`.
Depois de mudar o servidor, rode o build e faça commit do `dist/`.
