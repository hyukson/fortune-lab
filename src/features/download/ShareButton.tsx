import { useEffect, useRef, useState } from 'react';

// 결과 공유 버튼 — 손금·관상·별자리·타로 결과 화면에서 "결과 이미지로 저장" 옆에 둠
//
// 사용법: <ShareButton text="내 관상은 「뜻을 이루는 관록상」" path="/face" className="face-btn-ghost" />
//
// 동작:
//  - 공유 기능(Web Share)이 있는 브라우저(휴대폰 대부분, Windows Chrome·Edge 등): 공유 창을 띄움 (카톡·메시지 등)
//  - 없으면: "결과 한 줄 + 링크"를 클립보드에 복사하고 버튼 글자로 알려 줌
// 결과는 각자 브라우저에만 저장되므로, 링크를 받은 사람은 같은 결과가 아니라 그 운세 페이지로 들어가 직접 해 보게 됨
//  (결과 그림을 보내고 싶으면 옆의 저장 버튼 — 휴대폰에서는 그 버튼도 공유 창으로 열림)

type Props = {
  text: string; // 결과 한 줄 (예: 내 관상은 「뜻을 이루는 관록상」)
  path: string; // 링크로 보낼 운세 페이지 (예: /face)
  className?: string; // 기능별 보조 버튼 모양
};

type Status = 'idle' | 'copied' | 'error';

/** 지금 사이트 주소 기준으로 그 운세 페이지 링크 (HashRouter: .../fortune-lab/#/face) */
function pageUrl(path: string) {
  return `${window.location.origin}${window.location.pathname}#${path}`;
}

export default function ShareButton({ text, path, className = 'btn' }: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function flash(next: Status) {
    setStatus(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 2200);
  }

  async function handleClick() {
    const url = pageUrl(path);
    const message = `${text}\n운세연구소에서 나도 해 보기 👉`;
    if (navigator.share) {
      try {
        await navigator.share({ title: '운세연구소', text: message, url });
        return;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return; // 공유 창을 닫음
        // 공유 실패 → 아래에서 링크 복사
      }
    }
    try {
      await navigator.clipboard.writeText(`${message} ${url}`);
      flash('copied');
    } catch {
      flash('error');
    }
  }

  return (
    <button type="button" className={className} onClick={handleClick} data-download-ignore>
      {status === 'copied' ? '링크를 복사했어요' : status === 'error' ? '복사하지 못했어요' : '결과 공유하기'}
    </button>
  );
}
