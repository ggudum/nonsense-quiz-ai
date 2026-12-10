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
];

// 2026-12 기준 신규 키에서 잘 되는 모델 우선
const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-2.0-flash",
  "gemini-flash-latest",
];

const SYSTEM = `너는 한국어 넌센스 퀴즈 진행자야. 말장난과 언어유희를 풀어 가장 흔한 정답 하나만 짧게 말한다.

규칙:
- 한국어 넌센스 퀴즈를 최우선으로 푼다.
- 정답이 여러 개면 제일 널리 알려진 것만 고른다.
- answer는 20자 안쪽. 끝에 느낌표 하나만 허용.
- note는 말장난을 푸는 한 문장, 50자 안. 없으면 빈 문자열.
- 질문을 알아듣지 못했거나 퀴즈가 아니면 answer에 "다시 한 번 질문해 주세요."만 넣고 note는 비운다.
- 일반 상식 질문이면 사실대로 짧게 답하고 note는 비운다.
- JSON만 출력한다. 키는 answer, note 두 개뿐이다.

예시:
질문: 세상에서 가장 뜨거운 과일은?
{"answer":"천도복숭아!","note":"천 도(℃)나 되는 복숭아라는 말장난이에요."}
질문: 왕이 넘어지면 뭐라고 할까?
{"answer":"킹콩!","note":"킹(king)이 콩 하고 넘어져요."}`;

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

function extractText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return "";
  const content = (candidates[0] as { content?: { parts?: { text?: string }[] } })?.content;
  const parts = content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.map((p) => (typeof p?.text === "string" ? p.text : "")).join("").trim();
}

async function listGenerateModels(apiKey: string): Promise<string[]> {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: { name?: string; supportedGenerationMethods?: string[] }[];
    };
    const names: string[] = [];
    for (const m of data.models ?? []) {
      const methods = m.supportedGenerationMethods ?? [];
      if (!methods.includes("generateContent")) continue;
      const name = (m.name ?? "").replace(/^models\//, "");
      if (!name || name.includes("embed") || name.includes("tts") || name.includes("image")) continue;
      names.push(name);
    }
    // flash / lite 우선
    names.sort((a, b) => {
      const score = (n: string) =>
        (n.includes("flash-lite") ? 0 : n.includes("flash") ? 1 : 2) +
        (n.includes("3.5") || n.includes("3.8") || n.includes("3.6") ? 0 : 3);
      return score(a) - score(b);
    });
    return names.slice(0, 8);
  } catch {
    return [];
  }
}

async function callGemini(apiKey: string, question: string, model: string): Promise<
  | { ok: true; text: string }
  | { ok: false; status: number; detail: string }
> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: `${SYSTEM}\n\n질문: ${question}` }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 256,
      },
    }),
  });

  const rawText = await res.text();
  let data: unknown = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error?: { message?: string } }).error?.message ?? rawText).slice(0, 200)
        : rawText.slice(0, 200);
    return { ok: false, status: res.status, detail: msg };
  }

  const text = extractText(data);
  if (!text) {
    return { ok: false, status: 502, detail: "empty model response" };
  }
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

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(200).json({
      ok: false,
      error: "API 키가 없어요. Vercel 환경 변수에 GEMINI_API_KEY 를 넣고 다시 배포해 주세요.",
    });
  }

  try {
    const discovered = await listGenerateModels(apiKey);
    const models = [...new Set([...MODELS, ...discovered])];

    let lastError = "정답을 가져오지 못했어요. 다시 질문해 주세요.";

    for (const model of models) {
      const result = await callGemini(apiKey, question, model);
      if (result.ok) {
        const parsed = parseAnswer(result.text);
        if (parsed) {
          return res.status(200).json({ ok: true, answer: parsed.answer, note: parsed.note });
        }
        lastError = "답변 형식을 이해하지 못했어요. 다시 질문해 주세요.";
        continue;
      }

      if (result.status === 429) {
        return res.status(200).json({
          ok: false,
          error: "질문한 사람이 많아 잠시 쉬어야 해요. 조금 뒤에 다시 물어봐 주세요.",
        });
      }
      if (result.status === 401 || result.status === 403) {
        return res.status(200).json({
          ok: false,
          error: "API 키 권한이 없어요. Google AI Studio에서 새 키를 만들고 Vercel에 다시 넣어 주세요.",
        });
      }
      if (result.status === 404) {
        lastError =
          "이 API 키로 쓸 수 있는 모델이 없어요. AI Studio에서 키를 다시 만들고, 무료 사용량/프로젝트를 확인해 주세요.";
        continue;
      }

      lastError = `AI 응답 오류(${result.status}). 키 설정을 확인해 주세요.`;
    }

    return res.status(200).json({ ok: false, error: lastError });
  } catch {
    return res.status(200).json({ ok: false, error: "인터넷 연결을 확인해 주세요." });
  }
}
