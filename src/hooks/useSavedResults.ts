import { useEffect, useState } from 'react';
import {
  loadFortuneResults,
  RESULTS_CHANGED,
  type FortuneKind,
  type FortuneResult,
} from '../features/chatbot/resultStore';

/**
 * 이미 본 운세 결과 (AI 운세 상담용 결과 보관함을 같이 읽음)
 * 결과가 저장·삭제되면(같은 탭: RESULTS_CHANGED, 다른 탭: storage 이벤트) 바로 다시 읽음
 * 메인 메뉴의 도장, 결과 화면의 "이어서 보기"에서 사용
 */
export function useSavedResults() {
  const [saved, setSaved] = useState(readSaved);
  useEffect(() => {
    const update = () => setSaved(readSaved());
    window.addEventListener(RESULTS_CHANGED, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(RESULTS_CHANGED, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return saved;
}

function readSaved() {
  const map: Partial<Record<FortuneKind, FortuneResult>> = {};
  for (const r of loadFortuneResults()) map[r.kind] = r;
  return map;
}
