import OpenAI from "openai";
import process from "node:process";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

process.loadEnvFile(".env");

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const LESSON7_DIR = join(__dirname, "..", "Lesson_7_client_for_LLM_RAG");
const PYTHON = join(LESSON7_DIR, ".venv", "Scripts", "python.exe");
const RAG_SEARCH = join(__dirname, "rag_search.py");
const PROJECT_TOOLS = join(__dirname, "project_tools.py");
const SKILL_PATH_FWD = join(__dirname, "skills", "tz-helper").split("\\").join("/");
const MCP_URL = process.env.MCP_PUBLIC_URL ?? "http://127.0.0.1:8765/sse";

const PROVIDERS = {
  openrouter: {
    baseURL: process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL ?? "openrouter/free",
  },
  groq: {
    baseURL: "https://api.groq.com/openai/v1",
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
  },
};

const DEFAULT_QUERIES = {
  rag: "Какие основные цели проекта?",
  mcp: "Сколько чанков в базе знаний и какие документы проиндексированы?",
  skill: "Проверь структуру ТЗ по чеклисту tz-helper.",
};

const MODE_INSTRUCTIONS = {
  rag: "Вызови search_knowledge_base ОДИН РАЗ и ответь только по найденным фрагментам. После получения результата — отвечай, не вызывай инструмент снова.",
  mcp: "Вызови get_index_status и list_project_documents (каждый ОДИН раз). После получения результатов — отвечай.",
  skill: "Вызови read_tz_skill РОВНО ОДИН РАЗ. После получения содержимого чеклиста — сразу отвечай на вопрос пользователя, опираясь на этот чеклист. Больше не вызывай инструменты.",
  all: "Используй инструменты: search_knowledge_base для фактов из ТЗ, get_index_status/list_project_documents для статуса, read_tz_skill для чеклиста. Каждый инструмент вызывай не более одного раза.",
};

function getProvider(name) {
  const provider = PROVIDERS[name];
  if (!provider?.apiKey) {
    throw new Error(`Ключ для провайдера "${name}" не найден. Проверьте .env`);
  }
  return provider;
}

function getInstructions(mode) {
  return MODE_INSTRUCTIONS[mode] ?? MODE_INSTRUCTIONS.all;
}

function buildTools(mode) {
  const searchTool = {
    type: "function",
    name: "search_knowledge_base",
    description: "Семантический поиск по проиндексированному ТЗ.",
    strict: true,
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Поисковый запрос на русском языке" } },
      required: ["query"],
      additionalProperties: false,
    },
  };

  const statusTool = {
    type: "function",
    name: "get_index_status",
    description: "Статус векторного индекса ТЗ в ChromaDB (число чанков).",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
  };

  const listDocsTool = {
    type: "function",
    name: "list_project_documents",
    description: "Список файлов документов проекта в папке input/.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
  };

  const readSkillTool = {
    type: "function",
    name: "read_tz_skill",
    description: "Прочитать чеклист и правила skill tz-helper для анализа ТЗ.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
  };

  const nativeMcp = {
    type: "mcp",
    server_label: "tz-project",
    server_description: "MCP проекта ТЗ (нужен публичный URL через ngrok).",
    server_url: MCP_URL,
    require_approval: "never",
  };

  const nativeShell = {
    type: "shell",
    environment: {
      type: "local",
      skills: [
        {
          name: "tz-helper",
          description: "Чеклист анализа технического задания.",
          path: SKILL_PATH_FWD,
        },
      ],
    },
  };

  const useNativeMcp = Boolean(process.env.MCP_PUBLIC_URL);

  if (mode === "rag") return [searchTool];
  // mcp mode: use real MCP protocol if public URL available, otherwise function fallback
  if (mode === "mcp") return useNativeMcp ? [nativeMcp] : [statusTool, listDocsTool];
  if (mode === "skill") return [readSkillTool];
  // all mode: always use function tools to avoid model confusing MCP vs function scope
  return [searchTool, statusTool, listDocsTool, readSkillTool];
}

async function runPython(script, args = []) {
  const { stdout, stderr } = await execFileAsync(PYTHON, [script, ...args], {
    cwd: __dirname,
    maxBuffer: 10 * 1024 * 1024,
    encoding: "utf8",
    env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
  });
  if (stderr?.trim()) console.error(stderr.trim());
  return stdout.trim();
}

async function searchKnowledgeBase(query) {
  console.log(`[RAG]: search_knowledge_base("${query}")`);
  try {
    return (await runPython(RAG_SEARCH, [query])) || "Ничего не найдено.";
  } catch (err) {
    return JSON.stringify({
      error: "RAG недоступен",
      hint: "Запустите Docker Desktop: docker compose up -d && python run_rag.py index",
      details: (err.stderr?.toString?.() || err.message || "").slice(0, 400),
    });
  }
}

async function executeFunctionCall(toolCall) {
  const args = JSON.parse(toolCall.arguments || "{}");
  switch (toolCall.name) {
    case "search_knowledge_base":
      return searchKnowledgeBase(args.query ?? "");
    case "get_index_status":
      console.log("[MCP-fn]: get_index_status()");
      return runPython(PROJECT_TOOLS, ["status"]);
    case "list_project_documents":
      console.log("[MCP-fn]: list_project_documents()");
      return runPython(PROJECT_TOOLS, ["list_docs"]);
    case "read_tz_skill":
      console.log("[Skill-fn]: read_tz_skill()");
      return runPython(PROJECT_TOOLS, ["read_skill"]);
    default:
      return JSON.stringify({ error: `Unknown function: ${toolCall.name}` });
  }
}

function logOutputTypes(output, step) {
  const types = output.map((item) => item.type);
  console.log(`[Шаг ${step}] response.output types:`, types.join(", ") || "(пусто)");
  for (const item of output) {
    if (item.type === "function_call") {
      console.log(`  function_call: ${item.name}`, item.arguments);
    }
    if (item.type === "mcp_call") {
      console.log(`  mcp_call: ${item.name ?? "mcp"}`);
    }
    if (item.type === "shell_call" || item.type === "local_shell_call") {
      console.log(`  shell_call`);
    }
  }
}

async function runAgent(userInput, providerName, mode) {
  const provider = getProvider(providerName);
  const client = new OpenAI({ baseURL: provider.baseURL, apiKey: provider.apiKey });
  const tools = buildTools(mode);

  console.log(`[Провайдер]: ${providerName} / ${provider.model}`);
  console.log(`[Режим]: ${mode}`);
  console.log(`[Пользователь]: ${userInput}`);

  let input = [{ role: "user", content: userInput }];
  const calledTools = new Set();

  for (let step = 1; step <= 10; step++) {
    const response = await client.responses.create({
      model: provider.model,
      instructions: getInstructions(mode),
      tools,
      input,
    });

    logOutputTypes(response.output, step);
    input = input.concat(response.output);

    const functionCalls = response.output.filter((item) => item.type === "function_call");
    if (functionCalls.length === 0) {
      console.log(`\n[ИИ Финал]: ${response.output_text}`);
      return response;
    }

    for (const toolCall of functionCalls) {
      if (calledTools.has(toolCall.name)) {
        // Model is trying to call the same tool again — inject a note and stop loop
        console.warn(`[Предупреждение]: Повторный вызов ${toolCall.name} заблокирован.`);
        input.push({
          type: "function_call_output",
          call_id: toolCall.call_id,
          output: "Уже было вызвано. Используй предыдущий результат для ответа.",
        });
      } else {
        calledTools.add(toolCall.name);
        const result = await executeFunctionCall(toolCall);
        input.push({ type: "function_call_output", call_id: toolCall.call_id, output: result });
      }
    }
  }

  throw new Error("Превышен лимит шагов агента");
}

async function main() {
  const modeArg = process.argv[2]?.toLowerCase();
  const providerName = (process.env.LLM_PROVIDER ?? "openrouter").toLowerCase();
  let userInput = process.argv.slice(3).join(" ").trim();
  const mode = modeArg && DEFAULT_QUERIES[modeArg] ? modeArg : "all";

  if (!userInput && DEFAULT_QUERIES[mode]) userInput = DEFAULT_QUERIES[mode];
  if (!userInput) userInput = DEFAULT_QUERIES.rag;

  await runAgent(userInput, providerName, mode);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
