// 特定商取引法に基づく表記。内容は src/server/legal/tokushoho.ts（料金は pricing.ts の定数から生成）。
import type { Metadata } from "next";
import { buildTokushohoRows, SELLER_INFO } from "@/server/legal/tokushoho.js";

export const metadata: Metadata = {
  title: "特定商取引法に基づく表記｜合同会社絆",
};

export default function TokushohoPage() {
  const rows = buildTokushohoRows(SELLER_INFO);
  return (
    <main style={S.wrap}>
      <article style={S.card}>
        <p style={S.eyebrow}>
          <a href="/" style={S.back}>
            ← サービス案内へ
          </a>
        </p>
        <h1 style={S.h1}>特定商取引法に基づく表記</h1>
        <dl style={S.list}>
          {rows.map((r) => (
            <div key={r.label} style={S.row}>
              <dt style={S.dt}>{r.label}</dt>
              <dd style={S.dd}>{r.value}</dd>
            </div>
          ))}
        </dl>
      </article>
    </main>
  );
}

const S: Record<string, React.CSSProperties> = {
  wrap: {
    minHeight: "100vh",
    padding: "2rem 1rem",
    background: "#f6f8f6",
    fontFamily: '"Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,system-ui,sans-serif',
    color: "#253026",
  },
  card: {
    width: "min(100%, 760px)",
    margin: "0 auto",
    background: "#fff",
    borderRadius: 20,
    padding: "clamp(1.4rem, 4vw, 2.4rem)",
    boxShadow: "0 16px 40px -24px rgba(37,48,38,.35)",
  },
  eyebrow: { margin: "0 0 .6rem", fontSize: ".85rem" },
  back: { color: "#2f8f5b", textDecoration: "none" },
  h1: { fontSize: "clamp(1.3rem, 3.5vw, 1.6rem)", margin: "0 0 1.4rem" },
  list: { margin: 0 },
  // スマホでは見出し→本文の縦積み、広い画面では2列に並ぶ（flex-wrap）。
  row: {
    display: "flex",
    flexWrap: "wrap",
    gap: ".3rem 1.2rem",
    padding: "1rem 0",
    borderTop: "1px solid #e4eae6",
  },
  dt: { flex: "0 0 11rem", fontWeight: 700, fontSize: ".95rem" },
  dd: { flex: "1 1 18rem", margin: 0, fontSize: ".95rem", lineHeight: 1.85, whiteSpace: "pre-line", color: "#3d4a40" },
};
