// 담당: 장진영
// "내 운세 한 장으로 보기" 버튼 + 미리보기 팝업
//   버튼을 누르면 → 저장될 이미지(AllResultsCard)를 화면 크기에 맞춰 팝업으로 먼저 보여 줌
//   → 마음에 들면 팝업 안의 [이미지로 저장] (공용 DownloadButton) / 아니면 닫기
// 팝업 닫기: 닫기 버튼, 바깥 어두운 부분 클릭, ESC 키
//
// [AI 사용 표시] 이 파일은 Claude(AI)의 도움을 받아 작성했습니다.

import { useEffect, useState } from 'react';
import type { FortuneKind, FortuneResult } from '../chatbot/resultStore';
import AllResultsCard from './AllResultsCard';
import DownloadButton from './DownloadButton';

/** 저장 카드의 실제 크기 (download.css의 .dl-card와 같아야 함) */
const CARD_W = 928;
const CARD_H = 1005;

/**
 * 미리보기 카드를 화면에 다 들어오게 줄이는 비율 (위아래 버튼 자리 약 170px을 뺀 크기 기준, 최대 1배)
 * 창 크기가 바뀌면 다시 계산
 * [AI 도움: Claude]
 */
function useFitScale(open: boolean) {
  const calc = () => Math.min(1, (window.innerWidth - 32) / CARD_W, (window.innerHeight - 170) / CARD_H);
  const [scale, setScale] = useState(calc);
  useEffect(() => {
    if (!open) return;
    const onResize = () => setScale(calc());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);
  return scale;
}

export default function AllResultsSave({ saved }: { saved: Partial<Record<FortuneKind, FortuneResult>> }) {
  const [open, setOpen] = useState(false);
  const scale = useFitScale(open);

  // 팝업이 열려 있는 동안: ESC로 닫기 + 뒤쪽 페이지 스크롤 막기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        내 운세 한 장으로 보기
      </button>

      {open && (
        // 바깥(어두운 부분)을 누르면 닫힘
        <div className="all-modal" role="dialog" aria-modal="true" aria-label="내 운세 한 장 미리보기" onClick={() => setOpen(false)}>
          {/* 안쪽을 누를 때는 닫히지 않게 */}
          <div className="all-modal-body" onClick={(e) => e.stopPropagation()}>
            {/* 실제 크기 카드를 scale로 줄여서 보여 줌 (바깥 상자는 줄어든 크기만큼 자리 차지) */}
            <div className="all-modal-frame" style={{ width: CARD_W * scale, height: CARD_H * scale }}>
              <div className="dl-card" style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <AllResultsCard saved={saved} />
              </div>
            </div>
            <div className="all-modal-actions">
              <DownloadButton targetId="all-results" label="이미지로 저장" card={<AllResultsCard saved={saved} />} />
              <button type="button" className="btn all-modal-close" onClick={() => setOpen(false)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
