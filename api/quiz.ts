import type { VercelRequest, VercelResponse } from "@vercel/node";

type Classic = { test: (q: string) => boolean; answer: string; note: string };

// 초고속 응답용 대표 퀴즈 (인터넷 검색 없이 즉시)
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
];

// 검색 그라운딩이 되는 최신 모델 우선
const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-2.0-flash",
  "gemini-flash-latest",
];

const SYSTEM = `너는 한국어 넌센스 퀴즈 정답 검색기다.

반드시:
1) 구글 검색으로 같은 한국어 넌센스 퀴즈의 정답을 찾는다.
2) 블로그·유튜브·퀴즈 사이트에서 가장 많이 나오는 정답 하나만 고른다.
3) answer는 짧은 정답 + ! (20자 안).
4) note는 왜 그 답인지 한 줄.
5) 검색으로도 못 찾으면 {"answer":"잘 모르겠어요. 다시 질문해 주세요!","note":""}
6) JSON만 출력. 키는 answer, note.

예:
질문: 왕이 넘어지면?
{"answer":"킹콩!","note":"킹(king)이 콩 하고 넘어져요."}
질문: 형을 좋아하는 동생은?
{"answer":"형광펜!","note":"형을 광적으로 좋아하는 동생이에요."}`;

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

async function callGeminiSearch(
  apiKey: string,
  question: string,
  model: string,
): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Google Search 그라운딩으로 인터넷에서 정답 검색
  const body = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `${SYSTEM}\n\n다음 넌센스 퀴즈를 인터넷에서 검색해 가장 흔한 정답만 JSON으로 답해.\n질문: ${question}\n검색어 예: "${question} 넌센스 퀴즈 정답"`,
          },
        ],
      },
    ],
    tools: [{ google_search: {} }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 220,
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const rawText = await res.text();
  let data: unknown = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }

  if (!res.ok) {
    // google_search 미지원 모델이면 tools 없이 재시도는 호출부에서
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error?: { message?: string } }).error?.message ?? rawText).slice(0, 220)
        : rawText.slice(0, 220);
    return { ok: false, status: res.status, detail: msg };
  }

  const text = extractText(data);
  if (!text) return { ok: false, status: 502, detail: "empty model response" };
  return { ok: true, text };
}

async function callGeminiPlain(
  apiKey: string,
  question: string,
  model: string,
): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${SYSTEM}\n\n질문: ${question}\n(가능하면 알려진 한국어 넌센스 퀴즈 정답으로)`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 200,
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
        ? String((data as { error?: { message?: string } }).error?.message ?? rawText).slice(0, 220)
        : rawText.slice(0, 220);
    return { ok: false, status: res.status, detail: msg };
  }

  const text = extractText(data);
  if (!text) return { ok: false, status: 502, detail: "empty model response" };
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

  // 1) 대표 퀴즈는 즉시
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
    let lastError = "정답을 가져오지 못했어요. 다시 질문해 주세요.";

    // 2) 인터넷 검색(그라운딩) 우선
    for (const model of MODELS) {
      const result = await callGeminiSearch(apiKey, question, model);
      if (result.ok) {
        const parsed = parseAnswer(result.text);
        if (parsed) {
          return res.status(200).json({ ok: true, answer: parsed.answer, note: parsed.note });
        }
        lastError = "검색 결과를 이해하지 못했어요. 다시 질문해 주세요.";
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
      // 404/400 → 모델이 검색 미지원일 수 있음 → 다음 모델
      lastError = `검색 응답 오류(${result.status}). 다른 모델로 시도 중이에요.";
    }

    // 3) 검색 실패 시 일반 생성으로 한 번 더
    for (const model of MODELS) {
      const result = await callGeminiPlain(apiKey, question, model);
      if (result.ok) {
        const parsed = parseAnswer(result.text);
        if (parsed) {
          return res.status(200).json({ ok: true, answer: parsed.answer, note: parsed.note });
        }
      }
      if (result.status === 429) {
        return res.status(200).json({
          ok: false,
          error: "질문한 사람이 많아 잠시 쉬어야 해요. 조금 뒤에 다시 물어봐 주세요.",
        });
      }
    }

    return res.status(200).json({ ok: false, error: lastError });
  } catch {
    return res.status(200).json({ ok: false, error: "인터넷 연결을 확인해 주세요." });
  }
}
