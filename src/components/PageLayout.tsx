import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

// 기능 페이지 공통 틀. 모든 기능 페이지는 이 컴포넌트로 감싸주세요.
// 위쪽 줄(← 운세연구소 · 날짜) → 큰 명조 제목 → 설명 → 내용
type Props = {
  title: string;
  desc?: string;
  children?: ReactNode;
};

function today() {
  const d = new Date();
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`;
}

export default function PageLayout({ title, desc, children }: Props) {
  return (
    <main className="page">
      <div className="page-top">
        <Link to="/" className="back-link">← 운세연구소</Link>
        <span>{today()}</span>
      </div>
      <h1 className="page-title">{title}</h1>
      {desc ? <p className="page-desc">{desc}</p> : <div className="page-desc" />}
      {children}
    </main>
  );
}
