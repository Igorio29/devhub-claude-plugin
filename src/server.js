#!/usr/bin/env node
// Servidor MCP do DevHub: permite ao Claude usar a API do DevHub (GitLab e GitHub)
// diretamente, sem abrir o navegador.
//
// Configuração:
//   Token: gere no DevHub (Perfil > "Token para o Claude") e salve em ~/.devhub/token,
//          ou defina a variável DEVHUB_TOKEN.
//   DEVHUB_API_URL: URL do backend (padrão: produção).

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_URL = (process.env.DEVHUB_API_URL || "https://apidevhub.nexztech.com.br").replace(/\/+$/, "");
const TOKEN_FILE = process.env.DEVHUB_TOKEN_FILE || join(homedir(), ".devhub", "token");
const MAX_OUTPUT = 60_000;
const BOM = new RegExp("^" + String.fromCharCode(0xfeff));
const SETUP_HINT =
  'Gere um token no DevHub (Perfil > "Token para o Claude") e salve em ~/.devhub/token. Veja o README do plugin.';

function readToken() {
  if (process.env.DEVHUB_TOKEN) return process.env.DEVHUB_TOKEN.trim();
  try {
    const raw = readFileSync(TOKEN_FILE);
    // Aceita UTF-8 e o UTF-16 que o "> arquivo" do Windows PowerShell 5.1 grava.
    const utf16 = raw[0] === 0xff && raw[1] === 0xfe;
    return raw.toString(utf16 ? "utf16le" : "utf8").replace(BOM, "").trim();
  } catch {
    return "";
  }
}

async function request(method, path, { query, body } = {}) {
  const token = readToken();
  if (!token) {
    throw new Error(
      `Token do DevHub não encontrado em ${TOKEN_FILE}. ${SETUP_HINT}`
    );
  }

  const url = new URL(`${API_URL}/api${path.startsWith("/") ? path : `/${path}`}`);
  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }

  const headers = { Accept: "application/json", Authorization: `Bearer ${token}` };
  const init = { method, headers };
  if (body !== undefined && method !== "GET") {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    throw new Error(`Não foi possível conectar em ${API_URL}. O backend está rodando? (${error.message})`);
  }

  const text = await response.text();
  let data = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // resposta não-JSON (ex.: log de job): mantém como texto
  }

  if (!response.ok) {
    const detail = typeof data === "string" ? data : JSON.stringify(data);
    let hint = "";
    if (response.status === 401) {
      hint = /unauthenticated/i.test(detail)
        ? ` (token do DevHub inválido ou expirado. ${SETUP_HINT})`
        : " (o DevHub aceitou o token, mas o GitLab/GitHub recusou: o token OAuth do provedor provavelmente expirou; faça login de novo no DevHub pelo navegador)";
    }
    throw new Error(`${method} ${url.pathname} -> HTTP ${response.status}${hint}: ${detail.slice(0, 4000)}`);
  }

  return data;
}

function format(data) {
  let text = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  if (text.length > MAX_OUTPUT) {
    text = `${text.slice(0, MAX_OUTPUT)}\n\n… (saída truncada: ${text.length} caracteres no total)`;
  }
  return { content: [{ type: "text", text }] };
}

const server = new McpServer({ name: "devhub", version: "1.3.0" });

function tool(name, description, shape, handler) {
  server.registerTool(name, { description, inputSchema: shape }, async (args) => {
    try {
      return format(await handler(args));
    } catch (error) {
      return { content: [{ type: "text", text: `Erro: ${error.message}` }], isError: true };
    }
  });
}

// Projetos GitLab usam /projects/{id}; repositórios GitHub usam /v2/projects/{sourceProject}.
const provider = z.enum(["gitlab", "github"]).default("gitlab").describe("Provedor do projeto");
const projectId = z.number().int().positive().describe("ID do projeto (GitLab) ou do source project (GitHub)");
const base = (p, id) => (p === "github" ? `/v2/projects/${id}` : `/projects/${id}`);

// ---------- Genérico ----------

tool(
  "devhub_request",
  "Chamada livre à API do DevHub (prefixo /api é automático). Use para qualquer rota não coberta pelas outras ferramentas. Rotas em backend/routes/api.php.",
  {
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
    path: z.string().describe("Ex.: /projects/12/issues ou /v2/projects/3/pipelines"),
    query: z.record(z.any()).optional().describe("Parâmetros de query string"),
    body: z.any().optional().describe("Corpo JSON"),
  },
  ({ method, path, query, body }) => request(method, path, { query, body })
);

// ---------- Conta / visão geral ----------

tool("devhub_whoami", "Usuário autenticado e quais provedores (GitLab/GitHub) estão conectados.", {}, () =>
  request("GET", "/user")
);

tool(
  "devhub_dashboard",
  "Dashboard do DevHub. GitLab: resumo geral; GitHub: dashboard v2 (precisa de installation_id).",
  { provider, installation_id: z.number().int().optional() },
  ({ provider: p, installation_id }) =>
    p === "github" ? request("GET", "/v2/dashboard", { query: { installation_id } }) : request("GET", "/dashboard")
);

tool("devhub_github_installations", "Lista as instalações do GitHub App (necessário para listar repositórios GitHub).", {}, () =>
  request("GET", "/connections/github/installations")
);

// ---------- Projetos ----------

tool(
  "devhub_list_projects",
  "Lista projetos. GitLab: projetos dos quais o usuário é membro (type=membership) ou dono (type=owned), com campos resumidos. GitHub: repositórios de uma instalação (installation_id obrigatório).",
  {
    provider,
    installation_id: z.number().int().optional(),
    page: z.number().int().optional().describe("GitHub"),
    type: z
      .enum(["membership", "owned"])
      .default("membership")
      .describe("GitLab: membership = projetos em que é membro; owned = só os seus"),
    search: z.string().optional().describe("Filtra por nome/caminho"),
    full: z.boolean().optional().describe("GitLab: devolve todos os campos em vez do resumo"),
  },
  async ({ provider: p, installation_id, page, type, search, full }) => {
    // Sem type o backend repassa /api/v4/projects sem filtro e o GitLab devolve
    // projetos públicos aleatórios. search também vai na query (para quando o
    // backend passar a repassá-lo), mas o filtro local abaixo continua valendo.
    let items =
      p === "github"
        ? await request("GET", "/v2/projects", { query: { installation_id, page } })
        : await request("GET", "/projects", { query: { type, search } });
    let list = Array.isArray(items) ? items : Array.isArray(items?.data) ? items.data : null;
    if (!list) return items;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((x) =>
        JSON.stringify([x.name, x.full_name, x.path, x.path_with_namespace]).toLowerCase().includes(q)
      );
    }
    if (p !== "github" && !full) list = list.map(summarizeGitlabProject);
    return Array.isArray(items) ? list : { ...items, data: list };
  }
);

function summarizeGitlabProject(x) {
  return {
    id: x.id,
    name: x.name,
    path_with_namespace: x.path_with_namespace,
    web_url: x.web_url,
    default_branch: x.default_branch,
    last_activity_at: x.last_activity_at,
  };
}

tool("devhub_get_project", "Detalhes de um projeto.", { provider, project_id: projectId }, ({ provider: p, project_id }) =>
  request("GET", base(p, project_id))
);

tool("devhub_list_branches", "Branches do projeto.", { provider, project_id: projectId }, ({ provider: p, project_id }) =>
  request("GET", `${base(p, project_id)}/branches`)
);

tool("devhub_list_members", "Membros do projeto (para descobrir IDs/logins de assignees).", { provider, project_id: projectId }, ({ provider: p, project_id }) =>
  request("GET", `${base(p, project_id)}/members`)
);

tool("devhub_list_labels", "Labels do projeto.", { provider, project_id: projectId }, ({ provider: p, project_id }) =>
  request("GET", `${base(p, project_id)}/labels`)
);

tool(
  "devhub_list_files",
  "Árvore de arquivos do repositório.",
  { provider, project_id: projectId, path: z.string().optional(), ref: z.string().optional() },
  ({ provider: p, project_id, path, ref }) =>
    request("GET", `${base(p, project_id)}/files`, { query: p === "github" ? { path, ref } : { path, branch: ref } })
);

tool(
  "devhub_get_file",
  "Conteúdo de um arquivo (GitLab).",
  { project_id: projectId, path: z.string(), ref: z.string().optional() },
  ({ project_id, path, ref }) => request("GET", `/projects/${project_id}/file`, { query: { path, branch: ref } })
);

// ---------- Commits ----------

tool(
  "devhub_list_commits",
  "Commits do projeto.",
  { provider, project_id: projectId, ref: z.string().optional().describe("Branch/sha"), page: z.number().int().optional() },
  ({ provider: p, project_id, ref, page }) =>
    request("GET", `${base(p, project_id)}/commits`, {
      query: p === "github" ? { sha: ref } : { branch: ref, page },
    })
);

tool(
  "devhub_get_commit",
  "Detalhes de um commit (GitLab inclui diff com include_diff=true).",
  { provider, project_id: projectId, sha: z.string(), include_diff: z.boolean().default(false) },
  async ({ provider: p, project_id, sha, include_diff }) => {
    const commit = await request("GET", `${base(p, project_id)}/commits/${sha}`);
    if (!include_diff || p === "github") return commit;
    return { commit, diff: await request("GET", `/projects/${project_id}/commits/${sha}/diff`) };
  }
);

// ---------- Issues ----------

tool(
  "devhub_list_issues",
  "Issues do board do projeto, com campos resumidos (sem descrição; use full: true ou devhub_get_issue para o resto). Filtros locais: assignee (username ou \"me\") e search (no título). Para ver as issues atribuídas a você em todos os projetos, use devhub_my_issues.",
  {
    provider,
    project_id: projectId,
    state: z.enum(["opened", "open", "closed", "all"]).optional(),
    labels: z.string().optional().describe("Labels separados por vírgula"),
    assignee: z
      .string()
      .optional()
      .describe('Só issues atribuídas a este username (GitLab) ou login (GitHub); "me" = usuário logado (GitLab)'),
    search: z.string().optional().describe("Filtra pelo título (sem diferenciar maiúsculas)"),
    full: z.boolean().optional().describe("Devolve todos os campos, incluindo a descrição"),
  },
  async ({ provider: p, project_id, state, labels, assignee, search, full }) => {
    let who;
    if (assignee) who = assignee.trim().toLowerCase() === "me" ? await gitlabMe(p) : { username: assignee.trim() };
    const wanted = state === "open" ? "opened" : state;

    let items;
    if (p === "github") {
      const s = state === "opened" ? "open" : state;
      items = await request("GET", `${base(p, project_id)}/issues`, { query: { state: s, labels } });
    } else {
      items = await request("GET", `/projects/${project_id}/issues`, {
        query: gitlabIssueQuery({ state: wanted, labels, who, search }),
      });
    }
    let list = listOf(items);
    if (!list) return items;
    // Os filtros também rodam aqui: backends antigos ignoram a query e devolvem tudo.
    if (p !== "github") {
      if (wanted && wanted !== "all") list = list.filter((i) => i.state === wanted);
      if (labels) {
        const need = labels.split(",").map((l) => l.trim()).filter(Boolean);
        list = list.filter((i) => need.every((l) => labelNames(i).includes(l)));
      }
    }
    if (who) {
      learnUsername(list, who);
      list = list.filter((i) => isAssignedTo(i, who));
    }
    if (search) list = list.filter((i) => matchesTitle(i, search));
    if (!full) list = list.map(summarizeIssue);
    return Array.isArray(items) ? list : { ...items, data: list };
  }
);

tool(
  "devhub_my_issues",
  "Issues atribuídas ao usuário logado em todos os seus projetos GitLab (type=membership), agrupadas por projeto, com campos resumidos. Padrão: só as abertas.",
  {
    state: z.enum(["opened", "closed", "all"]).default("opened"),
    search: z.string().optional().describe("Filtra pelo título"),
    project_search: z.string().optional().describe("Só projetos cujo nome/caminho contém este texto"),
    username: z
      .string()
      .optional()
      .describe("Username GitLab de quem as issues estão atribuídas (padrão: o usuário logado)"),
  },
  async ({ state, search, project_search, username }) => {
    const [who, projectsRaw] = await Promise.all([
      username ? { username: username.trim() } : gitlabMe("gitlab"),
      request("GET", "/projects", { query: { type: "membership" } }),
    ]);
    let projects = listOf(projectsRaw) || [];
    if (project_search) {
      const q = project_search.toLowerCase();
      projects = projects.filter((x) => JSON.stringify([x.name, x.path_with_namespace]).toLowerCase().includes(q));
    }

    const errors = [];
    const groups = await mapLimit(projects, 4, async (proj) => {
      let issues;
      try {
        const query = gitlabIssueQuery({ state, who, search });
        issues = listOf(await request("GET", `/projects/${proj.id}/issues`, { query })) || [];
      } catch (error) {
        errors.push({ project_id: proj.id, project: proj.path_with_namespace, error: error.message });
        return null;
      }
      learnUsername(issues, who);
      const mine = issues
        .filter((i) => state === "all" || i.state === state)
        .filter((i) => isAssignedTo(i, who))
        .filter((i) => !search || matchesTitle(i, search))
        .map(summarizeIssue)
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      return mine.length
        ? { project_id: proj.id, project: proj.path_with_namespace, web_url: proj.web_url, issues: mine }
        : null;
    });

    const withIssues = groups.filter(Boolean);
    return clean({
      user: who.username ?? who.id,
      state,
      projects_checked: projects.length,
      total: withIssues.reduce((n, g) => n + g.issues.length, 0),
      projects: withIssues,
      errors: errors.length ? errors : undefined,
    });
  }
);

// Filtros que o backend (DevHub PR #3 em diante) repassa ao GitLab em /projects/{id}/issues.
// Backends anteriores ignoram a query; por isso o filtro local continua valendo.
function gitlabIssueQuery({ state, labels, who, search }) {
  return {
    state: state && state !== "all" ? state : undefined,
    labels: labels ? labels.split(",").map((l) => l.trim()).filter(Boolean).join(",") : undefined,
    assignee_username: who?.username,
    assignee_id: who?.username ? undefined : who?.id,
    search,
    per_page: 100,
  };
}

// Quando só o id do GitLab é conhecido (gitlab_username ainda nulo no /user), aprende
// o username com os assignees das issues. Altera who, que pode ser o cache de gitlabMe.
function learnUsername(issues, who) {
  if (who.username || who.id === undefined) return;
  for (const i of issues) {
    const match = [...(i.assignees || []), i.assignee].find((a) => a?.id !== undefined && String(a.id) === String(who.id));
    if (match?.username) {
      who.username = match.username;
      return;
    }
  }
}

function listOf(items) {
  return Array.isArray(items) ? items : Array.isArray(items?.data) ? items.data : null;
}

function labelNames(i) {
  return (i.labels || []).map((l) => (typeof l === "string" ? l : l?.name)).filter(Boolean);
}

function matchesTitle(i, search) {
  return String(i.title || "").toLowerCase().includes(search.toLowerCase());
}

function isAssignedTo(i, who) {
  const people = [...(i.assignees || []), ...(i.assignee ? [i.assignee] : [])];
  const name = who.username?.toLowerCase();
  return people.some(
    (a) =>
      (who.id !== undefined && a?.id !== undefined && String(a.id) === String(who.id)) ||
      (name && [a?.username, a?.login].some((u) => u && u.toLowerCase() === name))
  );
}

// Campos enxutos de uma issue (GitLab; GitHub com os nomes equivalentes).
function summarizeIssue(i) {
  const assignees = [...(i.assignees || []), ...(i.assignee && !(i.assignees || []).length ? [i.assignee] : [])];
  return clean({
    iid: i.iid ?? i.number,
    title: i.title,
    state: i.state,
    labels: labelNames(i),
    assignees: assignees.map((a) => a?.username ?? a?.login).filter(Boolean),
    author: i.author?.username ?? i.user?.login,
    web_url: i.web_url ?? i.html_url,
    updated_at: i.updated_at,
    task_completion_status: i.task_completion_status,
  });
}

// Identifica o usuário logado no GitLab. O /user do DevHub não expõe o id do
// GitLab, então usa-o se um dia vier e, senão, o dono dos projetos pessoais.
let gitlabMeCache;
async function gitlabMe(p) {
  if (p === "github") {
    throw new Error('assignee "me" só funciona no GitLab; no GitHub informe o seu login.');
  }
  if (gitlabMeCache) return gitlabMeCache;
  const user = await request("GET", "/user");
  const id = user?.gitlab_id;
  const username = user?.gitlab_username;
  if (id || username) return (gitlabMeCache = clean({ id, username }));

  const owned = listOf(await request("GET", "/projects", { query: { type: "owned" } })) || [];
  for (const proj of owned) {
    if (proj.owner?.id || proj.owner?.username) {
      return (gitlabMeCache = clean({ id: proj.owner.id, username: proj.owner.username }));
    }
  }
  const personal = owned.find((proj) => proj.namespace?.kind === "user" && proj.namespace?.path);
  if (personal) return (gitlabMeCache = { username: personal.namespace.path });
  throw new Error(
    "Não consegui descobrir seu usuário do GitLab (sem projetos pessoais). Informe o username em assignee/username."
  );
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

tool(
  "devhub_get_issue",
  "Uma issue, com comentários (notes) e MRs/PRs relacionados.",
  { provider, project_id: projectId, issue: z.number().int().describe("IID (GitLab) ou número (GitHub)") },
  async ({ provider: p, project_id, issue }) => {
    const b = `${base(p, project_id)}/issues/${issue}`;
    const [detail, notes, related] = await Promise.allSettled([
      request("GET", b),
      request("GET", `${b}/notes`),
      request("GET", p === "github" ? `${b}/change-requests` : `${b}/merge-requests`),
    ]);
    const val = (r) => (r.status === "fulfilled" ? r.value : `Erro: ${r.reason.message}`);
    return { issue: val(detail), notes: val(notes), related_changes: val(related) };
  }
);

tool(
  "devhub_create_issue",
  "Cria uma issue. GitLab usa assignee_ids (números); GitHub usa assignees (logins).",
  {
    provider,
    project_id: projectId,
    title: z.string(),
    description: z.string().optional(),
    labels: z.array(z.string()).optional(),
    assignee_ids: z.array(z.number().int()).optional(),
    assignees: z.array(z.string()).optional(),
  },
  ({ provider: p, project_id, title, description, labels, assignee_ids, assignees }) =>
    p === "github"
      ? request("POST", `${base(p, project_id)}/issues`, { body: { title, body: description, labels, assignees } })
      : request("POST", `/projects/${project_id}/issues/`, { body: { title, description, labels, assignee_ids } })
);

tool(
  "devhub_update_issue",
  "Atualiza uma issue (título, descrição, labels, assignees, abrir/fechar).",
  {
    provider,
    project_id: projectId,
    issue: z.number().int(),
    title: z.string().optional(),
    description: z.string().optional(),
    state: z.enum(["open", "closed"]).optional(),
    add_labels: z.array(z.string()).optional().describe("GitLab"),
    remove_labels: z.array(z.string()).optional().describe("GitLab"),
    labels: z.array(z.string()).optional().describe("GitHub: substitui todos os labels"),
    assignee_ids: z.array(z.number().int()).optional().describe("GitLab"),
    assignees: z.array(z.string()).optional().describe("GitHub"),
  },
  ({ provider: p, project_id, issue, title, description, state, add_labels, remove_labels, labels, assignee_ids, assignees }) => {
    if (p === "github") {
      const body = { title, body: description, state, labels, assignees };
      return request("PATCH", `${base(p, project_id)}/issues/${issue}`, { body: clean(body) });
    }
    const state_event = state === "closed" ? "close" : state === "open" ? "reopen" : undefined;
    const body = { title, description, state_event, add_labels, remove_labels, assignee_ids };
    return request("PUT", `/projects/${project_id}/issues/${issue}`, { body: clean(body) });
  }
);

tool(
  "devhub_move_issue",
  "Move uma issue GitHub entre colunas do board (open, in_progress, closed). No GitLab, use devhub_update_issue com add_labels/remove_labels.",
  { project_id: projectId, issue: z.number().int(), column: z.enum(["open", "in_progress", "closed"]) },
  ({ project_id, issue, column }) => request("PUT", `/v2/projects/${project_id}/issues/${issue}/column`, { body: { column } })
);

tool(
  "devhub_comment_issue",
  "Adiciona um comentário (note) em uma issue.",
  { provider, project_id: projectId, issue: z.number().int(), body: z.string() },
  ({ provider: p, project_id, issue, body }) => request("POST", `${base(p, project_id)}/issues/${issue}/notes`, { body: { body } })
);

tool(
  "devhub_create_issue_branch",
  "Cria uma branch vinculada a uma issue (GitLab).",
  { project_id: projectId, issue: z.number().int(), branch: z.string(), ref: z.string().describe("Branch de origem") },
  ({ project_id, issue, branch, ref }) =>
    request("POST", `/projects/${project_id}/issues/${issue}/branch`, { body: { branch, ref } })
);

// ---------- Merge Requests / Pull Requests ----------

tool(
  "devhub_list_merge_requests",
  "Lista merge requests (GitLab) ou pull requests (GitHub).",
  { provider, project_id: projectId, state: z.string().optional().describe("opened/merged/closed/all (GitLab) ou open/closed/all (GitHub)") },
  async ({ provider: p, project_id, state }) => {
    if (p === "github") return request("GET", `${base(p, project_id)}/change-requests`, { query: { state } });
    // O backend GitLab devolve todos os MRs; filtra aqui.
    const items = await request("GET", `/projects/${project_id}/merge-requests`);
    const wanted = state === "open" ? "opened" : state;
    return Array.isArray(items) && wanted && wanted !== "all" ? items.filter((m) => m.state === wanted) : items;
  }
);

tool(
  "devhub_get_merge_request",
  "Detalhes de um MR/PR, opcionalmente com diffs/arquivos alterados.",
  { provider, project_id: projectId, number: z.number().int().describe("IID do MR ou número do PR"), include_diff: z.boolean().default(false) },
  async ({ provider: p, project_id, number, include_diff }) => {
    const path = p === "github" ? `${base(p, project_id)}/change-requests/${number}` : `/projects/${project_id}/merge-requests/${number}`;
    const detail = await request("GET", path);
    if (!include_diff) return detail;
    return { detail, diff: await request("GET", p === "github" ? `${path}/files` : `${path}/diffs`) };
  }
);

tool(
  "devhub_create_merge_request",
  "Abre um merge request (GitLab) ou pull request (GitHub). Informe issue para vincular a uma issue.",
  {
    provider,
    project_id: projectId,
    title: z.string(),
    description: z.string().optional(),
    source_branch: z.string(),
    target_branch: z.string(),
    draft: z.boolean().optional(),
    issue: z.number().int().optional(),
  },
  ({ provider: p, project_id, title, description, source_branch, target_branch, draft, issue }) => {
    if (p === "github") {
      return request("POST", `${base(p, project_id)}/change-requests`, {
        body: clean({ title, body: description, head: source_branch, base: target_branch, draft, issue_number: issue }),
      });
    }
    const path = issue ? `/projects/${project_id}/issues/${issue}/merge-requests` : `/projects/${project_id}/merge-requests`;
    return request("POST", path, { body: clean({ title, description, source_branch, target_branch, draft }) });
  }
);

tool(
  "devhub_merge",
  "Faz o merge de um MR/PR. sha = SHA do head atual (obtenha com devhub_get_merge_request). Ação irreversível.",
  {
    provider,
    project_id: projectId,
    number: z.number().int(),
    sha: z.string(),
    merge_method: z.enum(["merge", "squash", "rebase"]).default("merge").describe("GitHub"),
    auto_merge: z.boolean().optional().describe("GitLab: mergear quando o pipeline passar"),
    should_remove_source_branch: z.boolean().optional().describe("GitLab"),
  },
  ({ provider: p, project_id, number, sha, merge_method, auto_merge, should_remove_source_branch }) =>
    p === "github"
      ? request("PUT", `${base(p, project_id)}/change-requests/${number}/merge`, { body: { sha, merge_method } })
      : request("PUT", `/projects/${project_id}/merge-requests/${number}/merge`, {
          body: clean({ sha, auto_merge, should_remove_source_branch }),
        })
);

// ---------- Pipelines / Actions ----------

tool(
  "devhub_list_pipelines",
  "Pipelines (GitLab) ou workflow runs (GitHub Actions).",
  { provider, project_id: projectId, branch: z.string().optional(), status: z.string().optional() },
  ({ provider: p, project_id, branch, status }) =>
    request("GET", `${base(p, project_id)}/pipelines`, { query: p === "github" ? { branch, status } : { ref: branch, status } })
);

tool(
  "devhub_get_pipeline",
  "Detalhes de um pipeline/run com seus jobs.",
  { provider, project_id: projectId, pipeline_id: z.number().int() },
  async ({ provider: p, project_id, pipeline_id }) => {
    const b = `${base(p, project_id)}/pipelines/${pipeline_id}`;
    const [pipeline, jobs] = await Promise.all([request("GET", b), request("GET", `${b}/jobs`)]);
    return { pipeline, jobs };
  }
);

tool(
  "devhub_job_log",
  "Log (trace) de um job — útil para diagnosticar falhas de CI.",
  { provider, project_id: projectId, job_id: z.number().int(), tail: z.number().int().default(300).describe("Últimas N linhas") },
  async ({ provider: p, project_id, job_id, tail }) => {
    const data = await request("GET", `${base(p, project_id)}/jobs/${job_id}/trace`);
    const text = typeof data === "string" ? data : data?.trace ?? data?.log ?? data?.content ?? JSON.stringify(data, null, 2);
    const lines = String(text).split(/\r?\n/);
    return lines.length > tail ? `… (${lines.length - tail} linhas omitidas)\n${lines.slice(-tail).join("\n")}` : text;
  }
);

tool(
  "devhub_pipeline_action",
  "Ação sobre pipeline/run: cancel, retry (GitLab) / rerun, rerun-failed-jobs (GitHub).",
  { provider, project_id: projectId, pipeline_id: z.number().int(), action: z.enum(["cancel", "retry", "rerun", "rerun-failed-jobs"]) },
  ({ provider: p, project_id, pipeline_id, action }) => {
    const a = p === "github" && action === "retry" ? "rerun" : p === "gitlab" && action === "rerun" ? "retry" : action;
    return request("POST", `${base(p, project_id)}/pipelines/${pipeline_id}/${a}`);
  }
);

tool(
  "devhub_run_pipeline",
  "Dispara um pipeline (GitLab) ou um workflow_dispatch (GitHub, workflow_id obrigatório — veja devhub_request GET /v2/projects/{id}/workflows).",
  {
    provider,
    project_id: projectId,
    ref: z.string(),
    workflow_id: z.number().int().optional(),
    variables: z.record(z.string()).optional().describe("GitLab: variáveis; GitHub: inputs"),
  },
  ({ provider: p, project_id, ref, workflow_id, variables }) => {
    if (p === "github") {
      if (!workflow_id) throw new Error("workflow_id é obrigatório para GitHub.");
      return request("POST", `${base(p, project_id)}/workflows/${workflow_id}/dispatch`, { body: clean({ ref, inputs: variables }) });
    }
    const vars = variables ? Object.entries(variables).map(([key, value]) => ({ key, value })) : undefined;
    return request("POST", `/projects/${project_id}/pipelines`, { body: clean({ ref, variables: vars }) });
  }
);

// ---------- Comentários de commit / AI review ----------

tool(
  "devhub_commit_comments",
  "Lista comentários de um commit, ou adiciona um se body for informado. Comentário em linha: file_path + line_number + line_side (obrigatórios no GitLab, máx. 2000 caracteres).",
  {
    provider,
    project_id: projectId,
    sha: z.string(),
    body: z.string().optional(),
    file_path: z.string().optional(),
    line_number: z.number().int().positive().optional(),
    line_side: z.enum(["old", "new"]).optional().describe("new = linha adicionada/atual; old = linha removida"),
    line_text: z.string().optional().describe("GitLab: texto da linha comentada"),
  },
  ({ provider: p, project_id, sha, body, file_path, line_number, line_side, line_text }) => {
    const path = `${base(p, project_id)}/commits/${sha}/comments`;
    if (!body) return request("GET", path);
    const payload = clean({ body, file_path, line_number, line_side, line_text: p === "gitlab" ? line_text : undefined });
    return request("POST", path, { body: payload });
  }
);

tool(
  "devhub_pr_review",
  "Publica uma review formal em um pull request do GitHub (APPROVE, REQUEST_CHANGES ou COMMENT). commit_id = SHA do head atual do PR.",
  {
    project_id: projectId,
    number: z.number().int(),
    event: z.enum(["APPROVE", "REQUEST_CHANGES", "COMMENT"]),
    body: z.string(),
    commit_id: z.string(),
  },
  ({ project_id, number, event, body, commit_id }) =>
    request("POST", `/v2/projects/${project_id}/change-requests/${number}/reviews`, { body: { event, body, commit_id } })
);

tool(
  "devhub_ai_review",
  "Solicita o AI review de um commit pelo bot do DevHub.",
  { provider, project_id: projectId, sha: z.string() },
  ({ provider: p, project_id, sha }) =>
    request("POST", p === "github" ? `${base(p, project_id)}/commits/${sha}/ai-review` : `/projects/${project_id}/commits/${sha}/comments/ai-review`)
);

function clean(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

await server.connect(new StdioServerTransport());
