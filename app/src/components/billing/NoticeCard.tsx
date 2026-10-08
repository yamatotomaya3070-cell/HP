// 決済まわりのお知らせ用カード（完了・管理画面などで共通）。下部に特商法表記へのリンクを出す。

import type { ReactNode } from "react";

export function NoticeCard({ icon, title, children }: { icon?: string; title: string; children: ReactNode }) {
  return (
    <main style={S.wrap}>
      <div style={S.card}>
        {icon && <div style={{ fontSize: "3rem" }}>{icon}</div>}
        <h1 style={S.h1}>{title}</h1>
        {children}
      </div>
      <p style={S.legal}>
        <a href="/tokushoho" style={S.legalLink}>
          特定商取引法に基づく表記
        </a>
      </p>
    </main>
  );
}

export const noticeStyles: Record<"p" | "cta" | "note", React.CSSProperties> = {
  p: { fontSize: "1rem", lineHeight: 1.9, color: "#4c5a4f", margin: "0 0 1rem" },
  cta: {
    display: "inline-block",
    margin: ".4rem 0 1rem",
    padding: ".9rem 1.6rem",
    borderRadius: 999,
    background: "#2f8f5b",
    color: "#fff",
    fontWeight: 700,
    textDecoration: "none",
  },
  note: { fontSize: ".85rem", lineHeight: 1.8, color: "#6b7a6f", margin: 0 },
};

const S: Record<string, React.CSSProperties> = {
  wrap: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    alignContent: "center",
    gap: "1rem",
    padding: "2rem 1rem",
    background: "linear-gradient(160deg,#eafaf0,#d6efe0)",
    fontFamily: '"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,system-ui,sans-serif',
    color: "#253026",
    textAlign: "center",
  },
  card: {
    width: "min(100% - 2rem, 480px)",
    background: "#fff",
    borderRadius: 24,
    padding: "2.4rem",
    boxShadow: "0 20px 50px -20px rgba(37,48,38,.35)",
  },
  h1: { fontSize: "1.5rem", margin: "0.6rem 0 1rem" },
  legal: { margin: 0, fontSize: ".8rem" },
  legalLink: { color: "#6b7a6f" },
};
