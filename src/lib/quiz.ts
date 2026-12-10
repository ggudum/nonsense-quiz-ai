import { createServerFn } from "@tanstack/react-start";

/** 화면으로 돌아가는 정답. 키나 원문 오류는 넣지 않는다. */
export type QuizReply =
  | { ok: true; answer: string; note: string }
  | { ok: false; error: string };

export type TranscriptReply =
  | { ok: true; text: string }
  | { ok: false; error: string };

type Classic = { test: (q: string) => boolean; answer: string; note: string };

// 말버릇처럼 굳은 문제는 모델을 부르기 전에 바로 답한다.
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
  return value.replace(/\s+/g, "").replace(/[?.!…,~"'“”]/g, "");
}

function classicAnswer(question: string): { answer: string; note: string } | null {
  const q = squash(question);
  for (const item of CLASSICS) {
    if (item.test(q)) return { answer: item.answer, note: item.note };
  }
  return null;
}

function readQuestion(input: unknown): string {
  if (!input || typeof input !== "object") {
    throw new Error("질문을 인식하지 못했어요.");
  }
  const question = (input as { question?: unknown }).question;
  if (typeof question !== "string") {
    throw new Error("질문을 인식하지 못했어요.");
  }
  const trimmed = question.trim().slice(0, 200);
  if (trimmed.length < 2) {
    throw new Error("질문이 너무 짧아요. 다시 말씀해 주세요.");
  }
  return trimmed;
}

function parseAnswer(raw: string): { answer: string; note: string } | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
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

function messageFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

function statusError(status: number): string {
  if (status === 429) {
    return "질문한 사람이 많아 잠시 쉬어야 해요. 조금 뒤에 다시 물어봐 주세요.";
  }
  if (status === 401 || status === 403) {
    return "AI 연결 권한이 없어요. 잠시 후 다시 시도해 주세요.";
  }
  if (status >= 500) {
    return "AI 서버가 응답하지 않았어요. 잠시 후 다시 물어봐 주세요.";
  }
  return "정답을 가져오지 못했어요. 다시 질문해 주세요.";
}

async function postChat(apiKey: string, question: string, signal: AbortSignal): Promise<Response> {
  return fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "grok-4.5",
      temperature: 0.2,
      max_tokens: 180,
      reasoning_effort: "low",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: question },
      ],
    }),
  });
}

export const askQuiz = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ question: readQuestion(input) }))
  .handler(async ({ data }): Promise<QuizReply> => {
    const known = classicAnswer(data.question);
    if (known) return { ok: true, ...known };

    // 키는 서버 환경에만 있다. 응답이나 로그로 내보내지 않는다.
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return { ok: false, error: "지금은 정답을 찾을 수 없어요. 잠시 후 다시 시도해 주세요." };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      let res = await postChat(apiKey, data.question, controller.signal);
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        res = await postChat(apiKey, data.question, controller.signal);
      }
      if (!res.ok) return { ok: false, error: statusError(res.status) };

      const body = (await res.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const text = messageFromContent(body.choices?.[0]?.message?.content);
      const parsed = parseAnswer(text);
      if (!parsed) {
        return { ok: false, error: "답변을 알아듣지 못했어요. 다시 질문해 주세요." };
      }
      return { ok: true, answer: parsed.answer, note: parsed.note };
    } catch {
      return { ok: false, error: "인터넷 연결을 확인해 주세요." };
    } finally {
      clearTimeout(timer);
    }
  });

function readAudio(input: unknown): { audioBase64: string; mime: string } {
  if (!input || typeof input !== "object") {
    throw new Error("녹음이 비어 있어요.");
  }
  const audioBase64 = (input as { audioBase64?: unknown }).audioBase64;
  const mime = (input as { mime?: unknown }).mime;
  if (typeof audioBase64 !== "string" || audioBase64.length < 80) {
    throw new Error("녹음이 너무 짧아요. 다시 말씀해 주세요.");
  }
  if (audioBase64.length > 2_000_000) {
    throw new Error("녹음이 너무 길어요. 짧게 다시 질문해 주세요.");
  }
  const type = typeof mime === "string" && mime.startsWith("audio/") ? mime.split(";")[0] : "audio/webm";
  return { audioBase64, mime: type };
}

function fileName(mime: string): string {
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "question.m4a";
  if (mime.includes("ogg")) return "question.ogg";
  if (mime.includes("wav")) return "question.wav";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "question.mp3";
  return "question.webm";
}

export const transcribeQuestion = createServerFn({ method: "POST" })
  .validator((input: unknown) => readAudio(input))
  .handler(async ({ data }): Promise<TranscriptReply> => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return { ok: false, error: "지금은 음성을 받아 적을 수 없어요. 잠시 후 다시 시도해 주세요." };
    }

    const bytes = Buffer.from(data.audioBase64, "base64");
    if (bytes.byteLength < 400) {
      return { ok: false, error: "녹음이 너무 짧아요. 다시 말씀해 주세요." };
    }

    const form = new FormData();
    form.append("model", "grok-voice-transcribe-2.0");
    form.append("language", "ko");
    form.append("format", "true");
    form.append("file", new Blob([bytes], { type: data.mime }), fileName(data.mime));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch("https://api.x.ai/v1/stt", {
        method: "POST",
        signal: controller.signal,
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });
      if (!res.ok) return { ok: false, error: statusError(res.status) };
      const body = (await res.json()) as { text?: unknown };
      const text = typeof body.text === "string" ? body.text.trim().slice(0, 200) : "";
      if (text.length < 2) {
        return { ok: false, error: "말씀을 알아듣지 못했어요. 다시 또박또박 말해 주세요." };
      }
      return { ok: true, text };
    } catch {
      return { ok: false, error: "인터넷 연결을 확인해 주세요." };
    } finally {
      clearTimeout(timer);
    }
  });
