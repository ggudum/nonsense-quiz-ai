import { Mic, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Phase = "idle" | "listening" | "thinking" | "answered";

type SpeechResult = {
  readonly isFinal: boolean;
  readonly 0: { transcript: string };
};

type SpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
};

type SpeechErrorEvent = { error: string };

type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
};

type RecognitionCtor = new () => BrowserRecognition;

const VOICE_KEY = "nq-voice";

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function stopSpeaking() {
  window.speechSynthesis?.cancel();
}

function speakKorean(text: string) {
  if (!window.speechSynthesis) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  synth.resume();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "ko-KR";
  utter.rate = 1;
  const voices = synth.getVoices();
  const korean = voices.filter((v) => v.lang.toLowerCase().startsWith("ko"));
  const preferred =
    korean.find((v) => /google|samsung|natural|premium/i.test(v.name)) ?? korean[0];
  if (preferred) utter.voice = preferred;
  synth.speak(utter);
}

function speechErrorMessage(code: string): string {
  if (code === "not-allowed" || code === "service-not-allowed") {
    return "마이크 권한이 필요해요. 브라우저에서 마이크를 허용해 주세요.";
  }
  if (code === "no-speech") return "목소리가 들리지 않았어요. 버튼을 다시 눌러 주세요.";
  if (code === "network") return "음성 인식에 연결하지 못했어요. 인터넷을 확인해 주세요.";
  if (code === "audio-capture") return "마이크를 찾지 못했어요. 연결을 확인해 주세요.";
  return "음성 인식을 시작하지 못했어요. 다시 눌러 주세요.";
}

export default function App() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("버튼을 누르면 듣기 시작해요");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceReady, setVoiceReady] = useState(false);

  const phaseRef = useRef<Phase>("idle");
  const voiceRef = useRef(true);
  const runRef = useRef(0);
  const recognitionRef = useRef<BrowserRecognition | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    voiceRef.current = voiceOn;
    if (!voiceOn) stopSpeaking();
  }, [voiceOn]);

  useEffect(() => {
    const saved = localStorage.getItem(VOICE_KEY);
    if (saved === "off") setVoiceOn(false);
    setVoiceReady(true);
    const synth = window.speechSynthesis;
    if (!synth) return;
    const warm = () => synth.getVoices();
    warm();
    synth.addEventListener("voiceschanged", warm);
    return () => {
      synth.removeEventListener("voiceschanged", warm);
      stopSpeaking();
      recognitionRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!voiceReady) return;
    localStorage.setItem(VOICE_KEY, voiceOn ? "on" : "off");
  }, [voiceOn, voiceReady]);

  function clearBoard() {
    setQuestion("");
    setAnswer("");
    setNote("");
    setError("");
  }

  async function solve(text: string, runId: number) {
    if (runRef.current !== runId) return;
    const questionText = text.trim();
    if (questionText.length < 2) {
      setPhase("idle");
      setStatus("질문이 너무 짧아요. 버튼을 다시 눌러 주세요.");
      return;
    }
    setQuestion(questionText);
    setPhase("thinking");
    setStatus("정답을 찾고 있어요");
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: questionText }),
      });
      const result = (await res.json()) as
        | { ok: true; answer: string; note: string }
        | { ok: false; error: string };
      if (runRef.current !== runId) return;
      if (!result.ok) {
        setError(result.error);
        setPhase("idle");
        setStatus("버튼을 누르면 다시 듣기 시작해요");
        return;
      }
      setAnswer(result.answer);
      setNote(result.note);
      setPhase("answered");
      setStatus("또 물으려면 버튼을 누르세요");
      if (voiceRef.current) speakKorean(result.answer);
    } catch {
      if (runRef.current !== runId) return;
      setError("인터넷 연결을 확인해 주세요.");
      setPhase("idle");
      setStatus("버튼을 누르면 다시 듣기 시작해요");
    }
  }

  function begin() {
    if (phaseRef.current === "thinking") return;
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setPhase("idle");
      setStatus("이 브라우저에서는 마이크를 쓸 수 없어요. Chrome에서 열어 주세요.");
      return;
    }

    const runId = runRef.current + 1;
    runRef.current = runId;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeaking();
    clearBoard();
    setPhase("listening");
    setStatus("질문을 듣고 있습니다...");
    window.speechSynthesis?.resume();

    const recognition = new Ctor();
    recognition.lang = "ko-KR";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let finalText = "";
    let latest = "";
    let failed = false;

    recognition.onresult = (event) => {
      if (runRef.current !== runId) return;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i];
        const said = piece?.[0]?.transcript ?? "";
        if (piece?.isFinal) finalText += said;
        else interim += said;
      }
      latest = `${finalText}${interim}`.trim();
      if (latest) setQuestion(latest);
    };

    recognition.onerror = (event) => {
      if (event.error === "aborted" || runRef.current !== runId) return;
      failed = true;
      setPhase("idle");
      setStatus(speechErrorMessage(event.error));
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (failed || runRef.current !== runId) return;
      if (phaseRef.current !== "listening") return;
      void solve(finalText.trim() || latest, runId);
    };

    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setPhase("idle");
      setStatus("음성 인식을 시작하지 못했어요. 다시 눌러 주세요.");
    }
  }

  function onMic() {
    if (phaseRef.current === "thinking") return;
    if (phaseRef.current === "listening") {
      recognitionRef.current?.stop();
      return;
    }
    begin();
  }

  function askAgain() {
    runRef.current += 1;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeaking();
    clearBoard();
    setPhase("idle");
    setStatus("버튼을 누르면 듣기 시작해요");
  }

  const listening = phase === "listening";
  const busy = phase === "thinking";

  return (
    <main
      style={{
        maxWidth: 512,
        margin: "0 auto",
        minHeight: "100dvh",
        padding: "0 20px 40px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          marginLeft: -20,
          marginRight: -20,
          height: 4,
          background: "var(--cinnabar)",
        }}
        aria-hidden="true"
      />

      <header style={{ paddingTop: 32, textAlign: "center" }}>
        <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: "var(--cinnabar)" }}>
          말로 묻는 퀴즈
        </p>
        <h1
          style={{
            margin: "8px 0 0",
            fontFamily: "var(--font-display)",
            fontSize: 36,
            fontWeight: 400,
            color: "var(--ink)",
          }}
        >
          넌센스 퀴즈 AI
        </h1>
        <p
          style={{
            margin: "12px 0 0",
            fontSize: 16,
            lineHeight: 1.5,
            color: "var(--muted)",
          }}
        >
          가운데 버튼을 누르고 퀴즈를 말해 보세요. 예를 들면, 왕이 넘어지면?
        </p>
      </header>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "32px 0" }}>
        <div style={{ position: "relative", width: 176, height: 176 }}>
          {listening ? (
            <>
              <span
                className="listen-ring"
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "999px",
                  background: "var(--cinnabar)",
                }}
              />
              <span
                className="listen-ring listen-ring-late"
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "999px",
                  background: "var(--cinnabar)",
                }}
              />
            </>
          ) : null}
          <button
            type="button"
            aria-label={listening ? "듣는 중. 누르면 멈춥니다" : "질문 듣기"}
            aria-pressed={listening}
            disabled={busy}
            onClick={onMic}
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 10,
              border: "none",
              borderRadius: "999px",
              display: "grid",
              placeItems: "center",
              color: "var(--paper)",
              background: listening ? "var(--ink)" : "var(--cinnabar)",
              boxShadow: "0 4px 14px rgba(28, 22, 18, 0.18)",
            }}
          >
            <Mic size={48} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <p
          style={{
            margin: "24px 0 0",
            minHeight: 24,
            textAlign: "center",
            fontSize: 16,
            color: "var(--muted)",
          }}
          aria-live="polite"
        >
          {status}
        </p>
      </div>

      <section
        style={{
          borderRadius: "var(--radius-card)",
          border: "1px solid var(--line)",
          background: "var(--card)",
          padding: "16px 20px",
        }}
      >
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 500, color: "var(--muted)" }}>질문</h2>
        <p
          style={{
            margin: "8px 0 0",
            minHeight: 28,
            fontSize: 18,
            lineHeight: 1.5,
            color: "var(--ink)",
            wordBreak: "keep-all",
          }}
        >
          {question || <span style={{ color: "var(--muted)" }}>아직 없어요</span>}
        </p>
      </section>

      <section
        style={{
          marginTop: 12,
          display: "flex",
          overflow: "hidden",
          borderRadius: "var(--radius-card)",
          border: "1px solid var(--line)",
          background: "var(--card)",
        }}
        aria-live="polite"
      >
        <div style={{ width: 6, flexShrink: 0, background: "var(--cinnabar)" }} aria-hidden="true" />
        <div style={{ minWidth: 0, flex: 1, padding: "16px 20px" }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 500, color: "var(--muted)" }}>정답</h2>
          {error ? (
            <p
              style={{
                margin: "8px 0 0",
                fontSize: 16,
                lineHeight: 1.5,
                color: "var(--ink)",
                wordBreak: "keep-all",
              }}
            >
              {error}
            </p>
          ) : answer ? (
            <div className="answer-in">
              <p
                style={{
                  margin: "8px 0 0",
                  fontFamily: "var(--font-display)",
                  fontSize: 30,
                  color: "var(--cinnabar)",
                  wordBreak: "keep-all",
                }}
              >
                {answer}
              </p>
              {note ? (
                <p
                  style={{
                    margin: "8px 0 0",
                    fontSize: 14,
                    lineHeight: 1.5,
                    color: "var(--muted)",
                    wordBreak: "keep-all",
                  }}
                >
                  {note}
                </p>
              ) : null}
            </div>
          ) : (
            <p style={{ margin: "8px 0 0", fontSize: 16, color: "var(--muted)" }}>
              들으면 여기에 적어요
            </p>
          )}
        </div>
      </section>

      <div
        style={{
          marginTop: 16,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <button
          type="button"
          role="switch"
          aria-checked={voiceOn}
          onClick={() => setVoiceOn((on) => !on)}
          style={{
            display: "flex",
            height: 48,
            alignItems: "center",
            gap: 12,
            borderRadius: 999,
            border: "1px solid var(--line)",
            background: "var(--card)",
            padding: "0 16px",
          }}
        >
          <span
            style={{
              position: "relative",
              height: 24,
              width: 44,
              borderRadius: 999,
              background: voiceOn ? "var(--cinnabar)" : "var(--muted)",
            }}
            aria-hidden="true"
          >
            <span
              style={{
                position: "absolute",
                top: 2,
                left: 2,
                width: 20,
                height: 20,
                borderRadius: 999,
                background: "var(--paper)",
                transform: voiceOn ? "translateX(20px)" : "translateX(0)",
                transition: "transform 0.15s ease",
              }}
            />
          </span>
          <span style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)" }}>
            음성 답변 {voiceOn ? "켜짐" : "꺼짐"}
          </span>
        </button>

        <button
          type="button"
          onClick={askAgain}
          style={{
            display: "flex",
            height: 48,
            alignItems: "center",
            gap: 8,
            borderRadius: 999,
            border: "1px solid var(--line)",
            background: "var(--card)",
            padding: "0 16px",
            fontSize: 14,
            fontWeight: 500,
            color: "var(--ink)",
          }}
        >
          <RotateCcw size={16} aria-hidden="true" />
          다시 질문하기
        </button>
      </div>
    </main>
  );
}
