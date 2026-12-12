import type { VercelRequest, VercelResponse } from "@vercel/node";

type Classic = { test: (q: string) => boolean; answer: string; note: string };

// 대표 퀴즈는 API 없이 즉시 응답
const CLASSICS: Classic[] = [
  {
    test: (q) => q.includes("뜨거운") && q.includes("과일"),
    answer: "천도복숭아!",
    note: "천 도(℃)나 되는 복숭아라는 말장난이에요.",
  },
  {
    test: (q) => q.includes("왕") && q.includes("넘어"),
    answer: "킹콩!",
    note: "킹(king)이 콩 하고 넘어져요.",
  },
  {
    test: (q) => q.includes("소가") && q.includes("웃"),
    answer: "우하하!",
    note: "소가 우는 소리 우, 그리고 하하예요.",
  },
  {
    test: (q) =>
      q.includes("웃") &&
      (q.includes("자동차") || (q.includes("차가") && !q.includes("기차"))),
    answer: "카카오!",
    note: "차(카)가 웃으면 카카오예요.",
  },
  {
    test: (q) => q.includes("야한") && (q.includes("물고기") || q.includes("생선")),
    answer: "멸치!",
    note: "멸(滅)할 치, 야한 물고기라는 말장난이에요.",
  },
  {
    test: (q) => q.includes("얼음") && q.includes("죽"),
    answer: "다이빙!",
    note: "얼음이 죽으면(die) 빙, 다이빙이에요.",
  },
  {
    test: (q) => q.includes("거북") && (q.includes("죽") || q.includes("임종")),
    answer: "꺼억!",
    note: "거북이의 마지막 마디가 꺼억이에요.",
  },
  {
    test: (q) => q.includes("형") && q.includes("좋아") && q.includes("동생"),
    answer: "형광펜!",
    note: "형을 광적으로 좋아하는 동생 → 형광펜이라는 말장난이에요.",
  },
  {
    test: (q) =>
      (q.includes("미국") && q.includes("비")) ||
      (q.includes("미국") && q.includes("비가")),
    answer: "워싱턴!",
    note: "Wash + ton → 워싱턴이라는 말장난이에요.",
  },
  {
    test: (q) => q.includes("바나나") && (q.includes("웃") || q.includes("웃음")),
    answer: "바나나킥!",
    note: "바나나가 웃으면 킥, 바나나킥이에요.",
  },
  {
    test: (q) => q.includes("사과") && (q.includes("웃") || q.includes("웃음")),
    answer: "풋사과!",
    note: "사과가 웃으면 풋, 풋사과예요.",
  },
  {
    test: (q) => q.includes("신이") && q.includes("화가"),
    answer: "신발!",
    note: "신이 화가 나면 신발이에요.",
  },
  {
    test: (q) => q.includes("반성문") && (q.includes("색") || q.includes("색깔")),
    answer: "핑크색!",
    note: "반성문은 핑크색(핑계)이라는 말장난이에요.",
  },
  {
    test: (q) => q.includes("가장") && q.includes("작은") && q.includes("바다"),
    answer: "눈물!",
    note: "세상에서 가장 작은 바다는 눈물이에요.",
  },
];

// OpenRouter 무료 텍스트 모델 (우선순위)
const MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "meta/muse-ember-1.1:free",
  "openrouter/free",
];

const SYSTEM = `너는 한국어 넌센스 퀴즈 진행자야.
말장난·언어유희 정답만 짧게 말한다.

규칙:
- answer는 20자 안, 가능하면 단어 + !
- note는 말장난 설명 한 줄
- 정답이 여러 개면 가장 흔한 것만
- 모르면 {"answer":"잘 모르겠어요. 다시 질문해 주세요!","note":""}
- JSON만 출력. 키는 answer, note

예:
{"answer":"킹콩!","note":"킹(king)이 콩 하고 넘어져요."}
{"answer":"형광펜!","note":"형을 광적으로 좋아하는 동생이에요."}
{"answer":"워싱턴!","note":"미국에 비가 오면 워싱턴(Wash+ton)이에요."}`;

function squash(value: string): string {
  return value.replace(/\s+/g, "").replace(/[?.!…,~"'“”']/g, "");
}

function classicAnswer(question: string): { answer: string; note: string } | null {
  const q = squash(question);
  for (const item of CLASSICS) {
    if (item.test(q)) return { answer: item.answer, note: item.note };
  }
  return null;
}

function parseAnswer(raw: string): { answer: string; note: string } | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const jsonText = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    const obj = JSON.parse(jsonText) as { answer?: unknown; note?: unknown };
    if (typeof obj.answer !== "string") return null;
    const answer = obj.answer.trim();
    if (!answer) return null;
    const note = typeof obj.note === "string" ? obj.note.trim() : "";
    return { answer: answer.slice(0, 80), note: note.slice(0, 160) };
  } catch {
    const fallback = cleaned.replace(/\s+/g, " ").trim();
    if (!fallback || fallback.length > 80) return null;
    return { answer: fallback, note: "" };
  }
}

function readBody(req: VercelRequest): { question?: string } {
  const raw = req.body;
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as { question?: string };
    } catch {
      return {};
    }
  }
  if (typeof raw === "object") return raw as { question?: string };
  return {};
}

function extractOpenRouterText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const message = (choices[0] as { message?: { content?: unknown } })?.message;
  const content = message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          const t = (part as { text?: unknown }).text;
          return typeof t === "string" ? t : "";
        }
        return "";
      })
      .join("")
      .trim();
  }
  return "";
}

async function callOpenRouter(
  apiKey: string,
  question: string,
  model: string,
): Promise<{ ok: true; text: string } | { ok: false; status: number }> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://nonsense-quiz-ai.vercel.app",
      "X-Title": "넌센스 퀴즈 AI",
    },
    body: JSON.stringify({
      model,
      temperature: 0.15,
      max_tokens: 200,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: question },
      ],
    }),
  });

  if (!res.ok) {
    return { ok: false, status: res.status };
  }

  const data: unknown = await res.json();
  const text = extractOpenRouterText(data);
  if (!text) return { ok: false, status: 502 };
  return { ok: true, text };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "POST 만 사용할 수 있어요." });
  }

  const body = readBody(req);
  const question = typeof body.question === "string" ? body.question.trim().slice(0, 200) : "";

  if (question.length < 2) {
    return res.status(400).json({ ok: false, error: "질문이 너무 짧아요. 다시 말씀해 주세요." });
  }

  const known = classicAnswer(question);
  if (known) {
    return res.status(200).json({ ok: true, answer: known.answer, note: known.note });
  }

  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(200).json({
      ok: false,
      error:
        "API 키가 없어요. Vercel 환경 변수에 OPENROUTER_API_KEY 를 넣고 다시 배포해 주세요.",
    });
  }

  try {
    for (const model of MODELS) {
      const result = await callOpenRouter(apiKey, question, model);
      if (result.ok) {
        const parsed = parseAnswer(result.text);
        if (parsed) {
          return res.status(200).json({ ok: true, answer: parsed.answer, note: parsed.note });
        }
        // 파싱 실패면 다음 모델
        continue;
      }

      if (result.status === 429) {
        return res.status(200).json({
          ok: false,
          error:
            "지금은 AI 사용량이 많아요. 1~2분 뒤에 다시 물어보거나, 대표 퀴즈(왕이 넘어지면 등)로 먼저 해보세요.",
        });
      }
      if (result.status === 401 || result.status === 403) {
        return res.status(200).json({
          ok: false,
          error: "OpenRouter API 키 권한이 없어요. 키를 다시 확인해 주세요.",
        });
      }
      // 404 등 → 다음 모델
    }

    return res.status(200).json({
      ok: false,
      error: "정답을 찾지 못했어요. 잠시 후 다시 질문해 주세요.",
    });
  } catch {
    return res.status(200).json({ ok: false, error: "인터넷 연결을 확인해 주세요." });
  }
}
