// 決済完了ページ（Stripe success_url の既定遷移先）。
// Checkout 開始時に ?m=<manage token> を付けて戻すので、事業所専用の「お支払い・解約の管理」リンクを案内する。
import type { Metadata } from "next";
import { TRIAL_DAYS } from "@/server/billing/pricing.js";
import { NoticeCard, noticeStyles as S } from "@/components/billing/NoticeCard.js";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "お手続きありがとうございます",
};

export default async function BillingSuccess({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  return (
    <NoticeCard icon="🎉" title="お手続きありがとうございます">
      <p style={S.p}>
        {TRIAL_DAYS}日間の無料体験を開始しました。担当者より、公開までの流れをご案内いたします。
        引き続き、ご不明点はメールのご返信でお気軽にお知らせください。
      </p>
      {m && (
        <>
          <p style={S.p}>
            解約やカードの変更は、次のページからいつでもできます。
            <strong>このページをブックマーク</strong>しておくと便利です。
          </p>
          <a href={`/billing/manage/${encodeURIComponent(m)}`} style={S.cta}>
            お支払い・解約の管理 →
          </a>
        </>
      )}
    </NoticeCard>
  );
}
