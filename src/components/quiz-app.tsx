import { useServerFn } from "@tanstack/react-start";
import { Mic, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { askQuiz, transcribeQuestion } from "@/lib/quiz";

type Phase = "idle" | "listening" | "transcribing" | "thinking" | "answered";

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
  if (typeof window === "undefined") return;
  window.speechSynthesis?.cancel();
}

function speakKorean(text: string): boolean {
  if (typeof window === "undefined" || !window.speechSynthesis) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  synth.resume();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "ko-KR";
  utter.rate = 1;
  const voices = synth.getVoices();
  const korean = voices.filter((voice) => voice.lang.toLowerCase().startsWith("ko"));
  const preferred =
    korean.find((voice) => /google|samsung|natural|premium/i.test(voice.name)) ?? korean[0];
  if (preferred) utter.voice = preferred;
  synth.speak(utter);
  return true;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const comma = dataUrl.indexOf(",");
      resolve(comma >= 0 ? dataUrl.slice(comma + 1) : "");
    };
    reader.onerror = () => reject(new Error("녹음을 읽지 못했어요."));
    reader.readAsDataURL(blob);
  });
}

function micErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "마이크 권한이 필요해요. 브라우저에서 마이크를 허용해 주세요.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "마이크를 찾지 못했어요. 기기에 마이크가 있는지 확인해 주세요.";
  }
  if (name === "NotReadableError") {
    return "마이크를 다른 앱이 사용 중이에요. 잠시 후 다시 눌러 주세요.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "마이크를 열지 못했어요. 다시 눌러 주세요.";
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

export function QuizApp() {
  const ask = useServerFn(askQuiz);
  const transcribe = useServerFn(transcribeQuestion);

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
  const stopRecordRef = useRef<(() => void) | null>(null);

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
      stopRecordRef.current?.();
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

  function haltInputs() {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopRecordRef.current?.();
    stopRecordRef.current = null;
    stopSpeaking();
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
      const result = await ask({ data: { question: questionText } });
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
    } catch (caught) {
      if (runRef.current !== runId) return;
      setError(caught instanceof Error ? caught.message : "인터넷 연결을 확인해 주세요.");
      setPhase("idle");
      setStatus("버튼을 누르면 다시 듣기 시작해요");
    }
  }

  function startWebSpeech(runId: number) {
    const Ctor = recognitionCtor();
    if (!Ctor) return false;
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
      if (
        (event.error === "network" || event.error === "service-not-allowed") &&
        typeof navigator.mediaDevices?.getUserMedia === "function"
      ) {
        void startRecorder(runId);
        return;
      }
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
      return true;
    } catch {
      recognitionRef.current = null;
      return false;
    }
  }

  async function startRecorder(runId: number) {
    if (runRef.current !== runId) return;
    setPhase("listening");
    setStatus("질문을 듣고 있습니다...");
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (runRef.current !== runId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      });

      audioCtx = new AudioContext();
      await audioCtx.resume();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);

      const started = Date.now();
      let heardSpeech = false;
      let silenceAt = 0;
      const timer = window.setInterval(() => {
        if (recorder.state !== "recording") return;
        analyser.getByteTimeDomainData(samples);
        let energy = 0;
        for (let i = 0; i < samples.length; i += 1) {
          const sample = (samples[i] - 128) / 128;
          energy += sample * sample;
        }
        const rms = Math.sqrt(energy / samples.length);
        const now = Date.now();
        if (rms > 0.025) {
          heardSpeech = true;
          silenceAt = 0;
        } else if (heardSpeech) {
          if (!silenceAt) silenceAt = now;
          else if (now - silenceAt > 900) recorder.stop();
        }
        if (now - started > 12_000) recorder.stop();
        if (!heardSpeech && now - started > 7_000) recorder.stop();
      }, 120);

      const blob = await new Promise<Blob>((resolve, reject) => {
        recorder.addEventListener("error", () => reject(new Error("녹음에 실패했어요.")), {
          once: true,
        });
        recorder.addEventListener(
          "stop",
          () => {
            window.clearInterval(timer);
            resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
          },
          { once: true },
        );
        stopRecordRef.current = () => {
          if (recorder.state === "recording") recorder.stop();
        };
        recorder.start(200);
      });

      stopRecordRef.current = null;
      if (runRef.current !== runId) return;
      if (!heardSpeech || blob.size < 400) {
        setPhase("idle");
        setStatus("목소리가 들리지 않았어요. 버튼을 다시 눌러 주세요.");
        return;
      }

      setPhase("transcribing");
      setStatus("방금 말한 내용을 적고 있어요");
      const audioBase64 = await blobToBase64(blob);
      const heard = await transcribe({
        data: { audioBase64, mime: blob.type || "audio/webm" },
      });
      if (runRef.current !== runId) return;
      if (!heard.ok) {
        setError(heard.error);
        setPhase("idle");
        setStatus("버튼을 누르면 다시 듣기 시작해요");
        return;
      }
      setQuestion(heard.text);
      await solve(heard.text, runId);
    } catch (caught) {
      if (runRef.current !== runId) return;
      setPhase("idle");
      setStatus(micErrorMessage(caught));
    } finally {
      stopRecordRef.current = null;
      stream?.getTracks().forEach((track) => track.stop());
      if (audioCtx) void audioCtx.close();
    }
  }

  function begin() {
    if (phaseRef.current === "thinking" || phaseRef.current === "transcribing") return;
    const runId = runRef.current + 1;
    runRef.current = runId;
    haltInputs();
    clearBoard();
    setPhase("listening");
    setStatus("질문을 듣고 있습니다...");
    window.speechSynthesis?.resume();
    if (startWebSpeech(runId)) return;
    if (typeof navigator.mediaDevices?.getUserMedia === "function") {
      void startRecorder(runId);
      return;
    }
    setPhase("idle");
    setStatus("이 브라우저에서는 마이크를 쓸 수 없어요. Chrome에서 열어 주세요.");
  }

  function onMic() {
    if (phaseRef.current === "thinking" || phaseRef.current === "transcribing") return;
    if (phaseRef.current === "listening") {
      const recognition = recognitionRef.current;
      if (recognition) recognition.stop();
      else stopRecordRef.current?.();
      return;
    }
    begin();
  }

  function askAgain() {
    runRef.current += 1;
    haltInputs();
    clearBoard();
    setPhase("idle");
    setStatus("버튼을 누르면 듣기 시작해요");
  }

  const listening = phase === "listening";
  const busy = phase === "thinking" || phase === "transcribing";
  const micLabel = listening ? "듣는 중. 누르면 멈춥니다" : "질문 듣기";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pb-10">
      <div className="-mx-5 h-1 bg-cinnabar" aria-hidden="true" />
      <header className="pt-8 text-center">
        <p className="text-sm font-medium tracking-wide text-cinnabar">말로 묻는 퀴즈</p>
        <h1 className="mt-2 font-display text-4xl text-balance text-ink">넌센스 퀴즈 AI</h1>
        <p className="mt-3 text-pretty text-base leading-relaxed text-muted">
          가운데 버튼을 누르고 퀴즈를 말해 보세요. 예를 들면, 왕이 넘어지면?
        </p>
      </header>

      <div className="flex flex-col items-center py-8">
        <div className="relative size-44">
          {listening ? (
            <>
              <span className="listen-ring absolute inset-0 rounded-full bg-cinnabar" />
              <span className="listen-ring listen-ring-late absolute inset-0 rounded-full bg-cinnabar" />
            </>
          ) : null}
          <button
            type="button"
            className={
              "absolute inset-0 z-10 grid place-items-center rounded-full text-paper shadow-md " +
              "motion-safe:transition-transform motion-safe:active:scale-95 " +
              "focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-4 focus-visible:ring-offset-paper " +
              "disabled:opacity-70 " +
              (listening ? "bg-ink" : "bg-cinnabar")
            }
            aria-label={micLabel}
            aria-pressed={listening}
            disabled={busy}
            onClick={onMic}
          >
            <Mic className="size-12" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-6 min-h-6 text-center text-base text-muted" aria-live="polite">
          {status}
        </p>
      </div>

      <section className="rounded-card border border-line bg-card px-5 py-4">
        <h2 className="text-sm font-medium tracking-wide text-muted">질문</h2>
        <p className="mt-2 min-h-7 break-keep text-lg leading-relaxed text-pretty text-ink">
          {question || <span className="text-muted">아직 없어요</span>}
        </p>
      </section>

      <section className="mt-3 flex overflow-hidden rounded-card border border-line bg-card" aria-live="polite">
        <div className="w-1.5 shrink-0 bg-cinnabar" aria-hidden="true" />
        <div className="min-w-0 flex-1 px-5 py-4">
          <h2 className="text-sm font-medium tracking-wide text-muted">정답</h2>
          {error ? (
            <p className="mt-2 break-keep text-base leading-relaxed text-pretty text-ink">{error}</p>
          ) : answer ? (
            <div className="answer-in">
              <p className="mt-2 break-keep font-display text-3xl text-balance text-cinnabar">{answer}</p>
              {note ? (
                <p className="mt-2 break-keep text-sm leading-relaxed text-pretty text-muted">{note}</p>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-base text-muted">들으면 여기에 적어요</p>
          )}
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={voiceOn}
          className="flex h-12 items-center gap-3 rounded-full border border-line bg-card px-4"
          onClick={() => setVoiceOn((on) => !on)}
        >
          <span
            className={
              "relative h-6 w-11 rounded-full " + (voiceOn ? "bg-cinnabar" : "bg-muted")
            }
            aria-hidden="true"
          >
            <span
              className={
                "absolute top-0.5 left-0.5 size-5 rounded-full bg-paper motion-safe:transition-transform " +
                (voiceOn ? "translate-x-5" : "translate-x-0")
              }
            />
          </span>
          <span className="text-sm font-medium text-ink">음성 답변 {voiceOn ? "켜짐" : "꺼짐"}</span>
        </button>
        <button
          type="button"
          className="flex h-12 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium text-ink"
          onClick={askAgain}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          다시 질문하기
        </button>
      </div>
    </main>
  );
}
