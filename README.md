# 넌센스 퀴즈 AI

말로 넌센스 퀴즈를 물으면 정답을 찾아 화면에 보여 주고, 원하면 음성으로도 읽어 주는 웹 앱입니다.

## 구성

| 구분 | 기술 |
|------|------|
| 텍스트 정답 | OpenRouter (예: `google/gemma-4-31b-it:free`) |
| 음성 답변 | 브라우저 TTS (추가 API 키 없음) |
| 음성 인식 | Web Speech API (`ko-KR`) |

## Vercel 환경 변수 (핸드폰)

1. [OpenRouter Keys](https://openrouter.ai/keys) 에서 API 키 발급
2. Vercel 프로젝트 → **Settings** → **Environment Variables**
3. 추가:
   - **Key:** `OPENROUTER_API_KEY`
   - **Value:** (발급한 키)
   - Production 체크
4. **Deployments** → 최신 배포 **Redeploy**

예전 `GEMINI_API_KEY` 는 더 이상 쓰지 않습니다. 지워도 됩니다.

## 주요 기능

- 원형 마이크 버튼으로 한국어 음성 인식
- 대표 넌센스 퀴즈 즉시 응답
- OpenRouter 로 그 외 정답 생성 (서버에서만 키 사용)
- 음성 답변 ON/OFF (브라우저가 텍스트를 읽어 줌)

## 보안

- API 키는 브라우저에 노출되지 않습니다 (`/api/quiz` 서버만 사용).
- `.env` 는 Git 에 올리지 마세요.
