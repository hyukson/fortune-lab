// 담당: 김예진
// AI 운세 상담 서버 주소 설정
//
// - 서버(server/chatbot)를 Cloudflare에 배포한 뒤 나온 주소를 DEPLOYED_URL에 넣으면 사이트가 진짜 AI로 답합니다.
//   (이 주소는 비밀이 아니라서 코드에 넣어도 됩니다. API 키는 서버에만 있습니다.)
// - 로컬에서만 테스트할 때는 프로젝트 맨 위에 .env.local 파일을 만들고
//   VITE_CHATBOT_API_URL=http://localhost:8787 을 적으면 됩니다. (.env.local은 깃허브에 올라가지 않음)
// - 주소가 비어 있거나 서버에 문제가 생기면 규칙 기반 답변으로 자동 대체됩니다.
//
// [AI 사용 표시] 이 파일의 코드는 Claude(AI)가 작성했습니다. (AI 사용 비율: 약 100%)

const DEPLOYED_URL = ''; // 예) 'https://fortune-lab-chatbot.<계정>.workers.dev'

export const CHATBOT_API_URL: string = import.meta.env.VITE_CHATBOT_API_URL || DEPLOYED_URL;

export const AI_TIMEOUT_MS = 30_000; // AI 답변을 기다리는 최대 시간
