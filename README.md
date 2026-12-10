# 넌센스 퀴즈 AI

말로 넌센스 퀴즈를 물으면 정답을 찾아 화면에 보여 주고, 원하면 음성으로도 읽어 주는 웹 앱입니다.

## Vercel 배포 (핸드폰)

1. [vercel.com](https://vercel.com) → GitHub 로 로그인
2. **Add New → Project** → `nonsense-quiz-ai` Import
3. **Environment Variables**
   - Key: `GEMINI_API_KEY`
   - Value: [Google AI Studio](https://aistudio.google.com/apikey) 에서 발급한 키
4. **Deploy**
5. 배포 후 키가 안 먹으면 **Deployments → Redeploy**

## 주요 기능

- 원형 마이크 버튼으로 한국어 음성 인식
- 대표 넌센스 퀴즈 즉시 응답
- Gemini API 로 정답 생성 (서버에서만 키 사용)
- 음성 답변 ON/OFF

## 보안

- API 키는 브라우저에 노출되지 않습니다 (`/api/quiz` 서버 함수만 사용).
- `.env` 는 Git 에 올리지 마세요.
