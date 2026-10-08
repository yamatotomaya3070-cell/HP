// 「お支払い・解約の管理」の案内ページ。マジックリンク（manage token）で到達し、
// ボタンから /api/billing/manage 経由で Stripe の管理画面（解約・カード変更・請求履歴）へ進む。

import type { Metadata } from "next";
import { prisma } from "@/lib/db.js";
import { verifyToken } from "@/lib/tokens.js";
import { SELLER_INFO } from "@/server/legal/tokushoho.js";
import { NoticeCard, noticeStyles as S } from "@/components/billing/NoticeCard.js";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "お支払い・解約の管理",
};

const ERROR_MESSAGES: Record<string, string> = {
  nocontract: "このリンクに対応するご契約が見つかりませんでした。カードのご登録がお済みでない可能性があります。",
  failed: "管理画面を一時的に開けませんでした。少し時間をおいて、もう一度お試しください。",
};

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const { token } = await params;
  const { e } = await searchParams;
  const contact = <p style={S.note}>お困りの場合は {SELLER_INFO.email} までご連絡ください。</p>;

  const auth = verifyToken(token, "manage");
  if (!auth.ok) {
    return (
      <NoticeCard title="リンクが無効です">
        <p style={S.p}>リンクの有効期限が切れているか、正しくありません。</p>
        {contact}
      </NoticeCard>
    );
  }

  const facility = await prisma.facility.findUnique({
    where: { id: auth.facilityId },
    select: { name: true },
  });
  const error = e ? ERROR_MESSAGES[e] : undefined;

  return (
    <NoticeCard title="お支払い・解約の管理">
      {facility && <p style={S.p}>{facility.name} さま</p>}
      {error && <p style={{ ...S.p, color: "#b4442c" }}>{error}</p>}
      <p style={S.p}>
        次のボタンから、<strong>解約</strong>・<strong>カードの変更</strong>・<strong>請求書の確認</strong>ができます。
      </p>
      <a href={`/api/billing/manage?token=${encodeURIComponent(token)}`} style={S.cta}>
        管理画面をひらく →
      </a>
      <p style={S.note}>
        無料体験中に解約された場合、料金はかかりません。解約後もホームページの公開は続きます（編集のみ停止）。
      </p>
      {contact}
    </NoticeCard>
  );
}
