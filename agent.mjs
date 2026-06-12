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
async function main() {
  // Вызов строго по новому синтаксису Responses API со слайда
  const response = await client.responses.create({
    // Используем отличную бесплатную модель, поддерживающую JSON
    model: "openrouter/free", 
    
    // Инструкции (системный промпт) теперь идут отдельным полем!
    instructions: "Ты исторический агент. Отвечай строго в формате JSON.", 
    
    // Ввод пользователя — тоже отдельное поле вместо массива messages
    input: "Кто был последним императором России?", 
    
    // Описываем схему прямо внутри text.format, как на твоем слайде
    text: {
      format: {
        type: "json_schema",
        name: "emperor_info",
        strict: true,
        schema: {
          type: "object",
          properties: {
            name: { type: "string" },
            birth_year: { type: "integer" }
          },
          required: ["name", "birth_year"]
        }
      }
    }
  });

  // Выводим результат в консоль (новое поле output_text со слайда)
  console.log(response.output_text);
}

main();