# 넌센스 퀴즈 AI

말로 넌센스 퀴즈를 물으면 정답을 찾아 화면에 보여 주고, 원하면 음성으로도 읽어 주는 웹 앱입니다.

## 주요 기능

- 원형 마이크 버튼 한 번으로 음성 인식 시작
- 한국어 넌센스 퀴즈에 맞춘 AI 정답
- 대표 퀴즈는 즉시 응답 (예: 왕이 넘어지면 → 킹콩)
- 음성 답변 ON/OFF
- 다시 질문하기
- API 키는 서버에서만 사용 (브라우저에 노출하지 않음)

## 사용 방법

1. 가운데 마이크 버튼을 누른다
2. 퀴즈를 말한다 (예: "왕이 넘어지면?")
3. 인식된 질문과 정답이 표시된다
4. 음성 답변이 켜져 있으면 정답을 읽어 준다

## 기술 구성

| 구분 | 기술 |
|------|------|
| UI | React, TanStack Start/Router, Tailwind CSS |
| 음성 인식 | Web Speech API (`ko-KR`), 필요 시 녹음 + 서버 STT |
| 음성 답변 | Web Speech Synthesis (한국어) |
| AI | 서버 함수에서 xAI Grok API 호출 |

## 로컬 실행 (App Builder / TanStack Start 환경)

이 저장소는 Grok App Builder에서 동작하던 앱의 핵심 소스를 담았습니다.
전체 스캐폴드(플랫폼 설정, `startup.sh` 등)는 App Builder 워크스페이스에 맞춰져 있습니다.

```bash
npm install
npm run dev
```

개발 서버는 `0.0.0.0:8080`에서 미리보기를 제공합니다.

## API 키

- 키를 소스 코드나 클라이언트에 넣지 마세요.
- 서버 환경 변수 `XAI_API_KEY` 를 사용합니다.
- 채팅·GitHub에 실제 키를 올리지 마세요. 노출됐다면 즉시 폐기 후 재발급하세요.

## 폴더 구조

```
src/
  components/quiz-app.tsx   # 마이크 UI, 음성 인식, 상태
  lib/quiz.ts               # AI 정답 · STT 서버 함수
  routes/index.tsx          # 홈 라우트
  routes/__root.tsx         # 문서 셸
  styles.css                # 디자인 토큰 · 애니메이션
public/
  favicon.svg
```

## 라이선스

개인 프로젝트용 예제입니다. 필요에 맞게 수정해 사용하세요.
