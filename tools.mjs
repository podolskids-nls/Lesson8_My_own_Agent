import OpenAI from "openai";
import process from "node:process";

process.loadEnvFile(".env");

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  throw new Error("OPENROUTER_API_KEY не найден. Добавьте ключ в файл .env");
}

const client = new OpenAI({
  baseURL: process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
  apiKey,
});

function checkIngredients(item) {
  console.log(`[Бэкенд]: checkIngredients вызвана для "${item}"`);
  if (item.toLowerCase().includes("oat") || item.toLowerCase().includes("овсян")) {
    return JSON.stringify({ available: true, message: "Овсяное молоко есть, осталось 2 литра." });
  }
  return JSON.stringify({ available: false, message: "Ингредиент отсутствует." });
}

const coffeeTools = [
  {
    type: "function",
    name: "check_ingredients",
    description: "Проверяет наличие кофейных ингредиентов или молока на складе.",
    parameters: {
      type: "object",
      properties: {
        item: { type: "string", description: "Название ингредиента" },
      },
      required: ["item"],
    },
  },
];

async function main() {
  const userInput =
    "Сделай мне раф на овсяном молоке, но сначала проверь, хватает ли ингредиентов";
  console.log(`[Пользователь]: ${userInput}`);

  let input = [{ role: "user", content: userInput }];

  const response1 = await client.responses.create({
    model: "openrouter/free",
    instructions:
      "Ты бариста-ассистент. Если пользователь просит проверить ингредиенты, обязательно вызови инструмент check_ingredients. Передавай в item тот ингредиент, который пользователь просит проверить (например, овсяное молоко).",
    tools: coffeeTools,
    input,
  });

  input = input.concat(response1.output);

  const toolCall = response1.output.find((item) => item.type === "function_call");

  if (!toolCall) {
    console.log(`\n[ИИ Финал]: ${response1.output_text}`);
    return;
  }

  const functionArgs = JSON.parse(toolCall.arguments);
  console.log(
    `[ИИ]: Вызов инструмента "${toolCall.name}" с аргументами:`,
    functionArgs,
  );

  let resultText = "";
  if (toolCall.name === "check_ingredients") {
    resultText = checkIngredients(functionArgs.item);
  }

  console.log("[Бэкенд -> ИИ]: Отправляем результат обратно в модель.");

  input.push({
    type: "function_call_output",
    call_id: toolCall.call_id,
    output: resultText,
  });

  const response2 = await client.responses.create({
    model: "openrouter/free",
    instructions: `Ты бариста-ассистент. Дай итоговую рекомендацию ТОЛЬКО на основе результата инструмента check_ingredients.
Правила:
- Используй только факты из JSON-ответа функции (поля available и message).
- Не придумывай ингредиенты, рецепты и советы, которых нет в ответе функции.
- Если available=true — скажи, что ингредиент есть, и можно готовить раф на овсяном молоке.
- Если available=false — скажи, что ингредиента нет, и раф пока готовить нельзя.
- Ответ: 1–2 коротких предложения на русском, без эмодзи.`,
    tools: coffeeTools,
    input,
  });

  console.log(`\n[ИИ Финал]: ${response2.output_text}`);
}

main();
