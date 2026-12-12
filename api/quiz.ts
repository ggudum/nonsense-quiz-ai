import type { VercelRequest, VercelResponse } from "@vercel/node";

type Classic = { test: (q: string) => boolean; answer: string; note: string };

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
    test: (q) =>
      q.includes("빠른") && (q.includes("닭") || q.includes("닭은")),
    answer: "후다닥!",
    note: "세상에서 가장 빠른 닭은 후다닥이에요.",
  },
  {
    test: (q) =>
      q.includes("초밥") && (q.includes("이빨") || q.includes("끼")),
    answer: "ESC!",
    note: "이(에) 스시 → ESC 라는 말장난이에요.",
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

const MODELS = [
  "meta/muse-ember-1.1:free",
  "google/gemma-4-31b-it:free",
  "openrouter/free",
];

const SYSTEM = `너는 한국어 넌센스 퀴즈 진행자야.
말장난·언어유희 정답만 짧게 말한다.

규칙:
- answer는 20자 안, 가능하면 단어 + !
- note는 말장난 설명 한 줄
- 정답이 여러 개면 가장 흔한 것만
- "초밥이 이빨에 끼면" 정답은 ESC (이+스시). 이쑤시개라고 하지 마.
- 모르면 {"answer":"잘 모르겠어요. 다시 질문해 주세요!","note":""}
- JSON만 출력. 키는 answer, note

예:
{"answer":"킹콩!","note":"킹(king)이 콩 하고 넘어져요."}
{"answer":"ESC!","note":"이(에) 스시 → ESC 예요."}`;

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
): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://nonsense-quiz-ai.vercel.app",
        "X-Title": "Nonsense Quiz AI",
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

    const raw = await res.text();
    let data: unknown = null;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }

    if (!res.ok) {
      let msg = raw.slice(0, 180);
      if (data && typeof data === "object" && "error" in data) {
        const err = (data as { error?: unknown }).error;
        if (typeof err === "string") msg = err.slice(0, 180);
        else if (err && typeof err === "object" && "message" in err) {
          const m = (err as { message?: unknown }).message;
          if (typeof m === "string") msg = m.slice(0, 180);
        }
      }
      return { ok: false, status: res.status, detail: msg };
    }

    const text = extractOpenRouterText(data);
    if (!text) return { ok: false, status: 502, detail: "empty response" };
    return { ok: true, text };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    return { ok: false, status: 0, detail: msg };
  }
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
        "OPENROUTER_API_KEY 가 없어요. Vercel 환경 변수에 키를 넣고 Redeploy 해 주세요.",
    });
  }

  let lastDetail = "";

  for (const model of MODELS) {
    const result = await callOpenRouter(apiKey, question, model);
    if (result.ok) {
      const parsed = parseAnswer(result.text);
      if (parsed) {
        return res.status(200).json({ ok: true, answer: parsed.answer, note: parsed.note });
      }
      lastDetail = "답 형식을 이해하지 못했어요.";
      continue;
    }

    lastDetail = result.detail || `status ${result.status}`;

    if (result.status === 401 || result.status === 403) {
      return res.status(200).json({
        ok: false,
        error: "OpenRouter API 키가 잘못됐거나 권한이 없어요. 키를 다시 확인해 주세요.",
      });
    }
    if (result.status === 429) {
      return res.status(200).json({
        ok: false,
        error: "사용량이 많아요. 1~2분 뒤에 다시 시도해 주세요.",
      });
    }
    if (result.status === 402) {
      return res.status(200).json({
        ok: false,
        error: "OpenRouter 크레딧이 부족해요. 무료 모델 한도나 Credits 를 확인해 주세요.",
      });
    }
  }

  return res.status(200).json({
    ok: false,
    error: lastDetail
      ? `정답을 가져오지 못했어요. (${lastDetail.slice(0, 80)})`
      : "정답을 가져오지 못했어요. 잠시 후 다시 질문해 주세요.",
  });
}
