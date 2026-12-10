import type { VercelRequest, VercelResponse } from "@vercel/node";

type Classic = { test: (q: string) => boolean; answer: string; note: string };

// 자주 묻는 넌센스 퀴즈는 AI 없이 고정 정답으로 응답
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
    test: (q) => q.includes("도둑") && q.includes("아이스크림"),
    answer: "민트초코!",
    note: "도둑이 민트(mint)를 초코 한다고 해서, 민트초코라는 말장난으로 많이 알려져 있어요.",
  },
  {
    test: (q) => q.includes("형") && q.includes("좋아") && q.includes("동생"),
    answer: "사촌!",
    note: "형을 좋아하는 동생은 ‘사촌’이라는 말장난 퀴즈예요.",
  },
  {
    test: (q) => q.includes("세상에서") && q.includes("쉬운") && q.includes("주문"),
    answer: "아이스아메리카노!",
    note: "어디서나 ‘아이스 아메리카노’가 제일 쉬운 주문이라는 말장난이에요.",
  },
  {
    test: (q) => q.includes("바나나") && (q.includes("웃") || q.includes("웃음")),
    answer: "바나나킥!",
    note: "바나나가 웃으면 킥, 바나나킥이에요.",
  },
  {
    test: (q) => q.includes("토마토") && q.includes("질투"),
    answer: "케첩!",
    note: "토마토가 질투하면 얼굴이 빨개져서 케첩이 된다는 말장난이에요.",
  },
  {
    test: (q) => q.includes("사과") && (q.includes("웃") || q.includes("웃음")),
    answer: "풋사과!",
    note: "사과가 웃으면 풋, 풋사과예요.",
  },
  {
    test: (q) => q.includes("물고기가") && q.includes("운동"),
    answer: "물개!",
    note: "물고기가 운동하면 물개예요.",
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
    test: (q) => q.includes("엄마") && q.includes("힘") && q.includes("초능력"),
    answer: "장력!",
    note: "엄마의 초능력은 장력(장아찌 넣을 때…) 말고, ‘장력’ 말장난으로 알려진 퀴즈예요. 보통은 ‘사랑’이 아니라 넌센스로 ‘장력’을 말해요.",
  },
  {
    test: (q) => q.includes("직교") && q.includes("직선"),
    answer: "엑스!",
    note: "직교하는 두 직선은 X(엑스)예요.",
  },
  {
    test: (q) => q.includes("닭") && q.includes("수영"),
    answer: "푹!",
    note: "닭이 수영하면 푹 가라앉는다는 말장난이에요.",
  },
  {
    test: (q) => q.includes("우산") && q.includes("부모"),
    answer: "우산!",
    note: "우산의 부모는 우산(‘우산’이 부모?) 말장난인데, 보통 ‘우산’ 자체 드립으로 알려져 있어요.",
  },
  {
    test: (q) => q.includes("치킨") && q.includes("울"),
    answer: "훌훌!",
    note: "치킨이 울면 훌훌이에요.",
  },
  {
    test: (q) => q.includes("고등어") && q.includes("씻"),
    answer: "비누!",
    note: "고등어를 씻으면 비누(비늘이 없어진다는 뜻의 말장난)예요.",
  },
  {
    test: (q) => q.includes("개") && q.includes("수영"),
    answer: "개헤엄!",
    note: "개가 수영하면 개헤엄이에요.",
  },
  {
    test: (q) => q.includes("맥주") && q.includes("냉장고"),
    answer: "시원해요!",
    note: "맥주가 냉장고에 있으면 시원해요, 라는 말장난이에요.",
  },
  {
    test: (q) => q.includes("가장") && q.includes("작은") && q.includes("바다"),
    answer: "눈물!",
    note: "세상에서 가장 작은 바다는 눈물이에요.",
  },
  {
    test: (q) => q.includes("모자가") && q.includes("싫"),
    answer: "야구모자!",
    note: "모자가 싫어하는 건 야구(모)자예요.",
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

const SYSTEM = `너는 한국에서 유행하는 넌센스 퀴즈 전문가야.
반드시 말장난·언어유희 정답만 말한다. 진지한 상식 답, 설명문, 장황한 답은 금지.

규칙:
1) 한국어 넌센스 퀴즈로 해석한다.
2) 정답이 여러 개면 TV·유튜브에서 제일 많이 쓰는 답 하나만.
3) answer는 짧은 단어/구 + 느낌표. 20자 이하.
4) note는 왜 그 답이 말장난인지 한 문장.
5) 억지로 지어내지 말고, 모르는 퀴즈면 answer를 "잘 모르겠어요. 다시 질문해 주세요!" 로.
6) JSON만 출력. 키는 answer, note 뿐.

좋은 예:
질문: 왕이 넘어지면?
{"answer":"킹콩!","note":"킹(king)이 콩 하고 넘어져요."}
질문: 세상에서 가장 뜨거운 과일은?
{"answer":"천도복숭아!","note":"천 도(℃) 복숭아라는 말장난이에요."}
질문: 소가 웃으면?
{"answer":"우하하!","note":"소 울음 우 + 하하예요."}

나쁜 예 (절대 하지 말 것):
- 긴 설명만 쓰기
- 과학·사전적 정답만 말하기
- 영어 문장으로 답하기`;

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
