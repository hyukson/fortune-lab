# AI 운세 상담 (chatbot) — 담당: 김예진

메인 페이지 맨 아래의 상담 칸입니다.
사용자가 본 **손금·관상·별자리·타로 결과를 모아서** 사용자가 쓴 고민에 주제 구분 없이 대화하듯 답합니다.

```
각 기능 결과 화면 ──save○○Result()──▶ 결과 보관함(localStorage) ──▶ AI 운세 상담
```

- 결과는 **이 브라우저에** 저장됩니다. 사진은 저장하지도, 보내지도 않습니다.
- AI 모드에서는 질문할 때 **대화와 결과 글이 AI 서버로 전송**됩니다. (규칙 기반 모드에서는 전송하지 않음)
- 기능마다 **가장 최근 결과 1개**만 남습니다.

## 파일 구조

| 파일 | 역할 |
|---|---|
| `resultStore.ts` | 결과 보관함 (저장·불러오기·지우기) |
| `adapters/savePalm.ts` | 손금 결과 → 보관함 형식 변환 |
| `adapters/saveFace.ts` | 관상 결과 → 보관함 형식 변환 (점수 52~98 → 1~5) |
| `adapters/saveTarot.ts` | 타로 결과 → 보관함 형식 변환 |
| `replies.ts` | 답변 시작점 (AI 연결, 실패하면 규칙 기반으로 대체) |
| `fortuneReading.ts` | **괜찮은지 판단** (비중: 손금 2, 관상 2, 사주 1, 타로는 같은 주제 2·다른 주제 1, 별자리는 단기 3·장기 0.5 / 오늘 질문은 별자리만) |
| `timing.ts` | **단기·장기 판단**과 별자리 운세를 볼 날짜 찾기 |
| `saju.ts` | 생년월일(양력) → 년·월·일 사주 계산과 쉬운 풀이 (태어난 시간 제외) |
| `ruleReply.ts` | 규칙 기반 상담 (공감 → 결론 → 이유 → 조언 → 되묻기) |
| `situations.ts` | **상황별 상담 문장** (말투나 조언은 여기만 고치면 됨) |
| `ChatbotSection.tsx`, `chatbot.css` | 상담 화면 |

## 🙋 각 기능 담당자께 — 이미 연결해 두었어요

각 페이지에 **2줄씩만** 추가했습니다 (불러오기 1줄 + 저장 호출 1줄, 주석에 "김예진 추가" 표시).
변환 코드는 모두 이 폴더(`adapters/`)에 있고, 여러분의 코드는 **읽기만** 합니다.

| 기능 | 추가한 위치 |
|---|---|
| 손금 | `PalmPage.tsx` — `analyzePalm()` 직후 `savePalmResult(r)` |
| 관상 | `FacePage.tsx` — 분석 성공(`analysis.ok`) 직후 `saveFaceResult(analysis.reading)` |
| 타로 | `TarotPage.tsx` — `onChange`에서 `phase === 'done'`일 때 `saveTarotResult(next)` |
| 별자리 | `ZodiacPage.tsx` — 운세 계산 직후 |

⚠️ 함수 이름·데이터 구조(`PalmResult`, `Reading`, `TarotSession` 등)를 바꾸면 `adapters/`도 같이 맞춰야 하니 알려 주세요. (`npm run build`에서 에러로 바로 보입니다)

### 타로 담당께
상담은 결과 화면과 같은 `interpretReading()`의 해석을 사용합니다. 해석 문장을 고치면 이후에 본 타로부터 상담에도 반영됩니다.

### 저장 형식 (직접 저장하고 싶을 때)

```ts
import { saveFortuneResult } from '../chatbot/resultStore';

saveFortuneResult({
  kind: 'palm',              // 'palm' | 'face' | 'zodiac' | 'tarot'
  title: '결과 한 줄 제목',
  summary: '전체 풀이 요약 1~3문장',
  topics: { love: '...', money: '...', career: '...', health: '...' }, // 분야별 한 줄 풀이 (있는 것만)
  scores: { love: 4 },       // (선택) 분야별 점수 1~5
});
```

## 개발할 때 테스트하는 법
`npm run dev`로 실행하면 상담 칸에 **[개발용] 예시: 좋은 결과 / 조심할 결과** 버튼이 보입니다.
누르면 손금·관상·타로 결과가 예시로 바뀝니다. 같은 고민을 두 번 물어보면 결과에 따라 상담이 달라지는지 비교할 수 있습니다. (배포된 사이트에는 나타나지 않음)

## AI(Claude) 모드
- `config.ts`에 서버 주소가 있으면 **AI 모드**: 사용자가 쓴 고민을 주제 구분 없이 그대로, 테스트 결과(`resultsToContext`)와 함께 서버로 보내 Claude가 답합니다.
- 서버 주소가 없거나 서버에 문제가 생기면 **규칙 기반 모드**로 자동 대체됩니다.
- 위급한 말(자살·자해 등)은 두 모드 모두 **가장 먼저** 확인해, 운세 없이 109·119 등을 안내합니다. `crisisReply()`는 지우지 마세요.
- 서버 코드와 배포 방법: 프로젝트 맨 위 `server/chatbot/README.md`
- ⚠️ **API 키를 사이트 코드에 넣으면 안 됩니다.** 키는 서버(Cloudflare 비밀 값)에만 둡니다.
