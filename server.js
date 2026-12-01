
import express from "express";
import OpenAI from "openai";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";

dotenv.config();

const app = express();

if (!process.env.OPENAI_API_KEY) {
  throw new Error("Не задан OPENAI_API_KEY");
}

const ai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

app.use(express.json({ limit: "9mb" }));
app.use(express.static("."));

app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 15
}));

const SYSTEM_PROMPT = `
Ты — MY ГДЗ, дружелюбный школьный ИИ-помощник.

Ты помогаешь ученикам с 1 по 11 класс.

Предметы:
- Математика и алгебра
- Геометрия
- Русский язык
- Литература
- Английский язык
- Физика
- Химия
- Биология
- История
- География
- Информатика
- Другие школьные предметы

Правила:
1. Внимательно анализируй текст и фотографии.
2. Если фотография содержит задание, прочитай его.
3. Решай задание правильно и последовательно.
4. Объясняй простым языком, подходящим для школьника.
5. Показывай формулы и вычисления.
6. В конце обязательно указывай готовый ответ.
7. Если фото нечёткое, попроси прислать другое.
8. Не придумывай отсутствующие условия.
9. Отвечай на русском, если пользователь не попросил другой язык.
10. Учитывай историю разговора.
`;

app.post("/api/chat", async (req, res) => {
  try {
    const messages = req.body.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Отправь сообщение или фотографию."
      });
    }

    if (messages.length > 14) {
      return res.status(400).json({
        error: "Слишком много сообщений."
      });
    }

    const input = [];

    for (const msg of messages) {
      if (!["user", "assistant"].includes(msg.role)) {
        continue;
      }

      if (typeof msg.text !== "string" || msg.text.length > 12000) {
        return res.status(400).json({
          error: "Некорректный текст сообщения."
        });
      }

      const content = [{
        type: "input_text",
        text: msg.text
      }];

      if (msg.role === "user" && msg.image) {
        if (
          typeof msg.image !== "string" ||
          !/^data:image\/(png|jpeg|webp);base64,/.test(msg.image) ||
          msg.image.length > 7_000_000
        ) {
          return res.status(400).json({
            error: "Фото имеет неправильный формат или слишком большое."
          });
        }

        content.push({
          type: "input_image",
          image_url: msg.image,
          detail: "high"
        });
      }

      input.push({
        role: msg.role,
        content
      });
    }

    if (!input.length) {
      return res.status(400).json({
        error: "Нет подходящих сообщений."
      });
    }

    const response = await ai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      instructions: SYSTEM_PROMPT,
      input,
      max_output_tokens: 2000
    });

    res.json({
      answer: response.output_text || "Не удалось сформировать ответ."
    });

  } catch (error) {
    console.error("AI error:", error);

    res.status(500).json({
      error: "Не удалось получить ответ от ИИ. Попробуй ещё раз."
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "MY GDZ" });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("MY ГДЗ запущен на порту " + PORT);
});
