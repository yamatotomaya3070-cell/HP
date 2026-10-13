// 決済導線の入口ページ。マジックリンク（billing token）で到達し、プラン説明＋CTAを出す。
// CTAは /api/billing/checkout?token=... に遷移し、Stripe（キーがあれば本番）Checkout へ。

import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db.js";
import { verifyToken } from "@/lib/tokens.js";
import {
  TRIAL_DAYS,
  MONTHLY_FEE,
  MONTHLY_FEE_PRO,
  PRO_EDIT_FEE,
  PRO_EDIT_FEE_PRO_PLAN,
} from "@/server/billing/lifecycle.js";
import {
  CheckIcon,
  CircleCheckIcon,
  GlobeIcon,
  InfoIcon,
  LockIcon,
  XIcon,
} from "@/components/billing/icons";
import styles from "./billing.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "プランのご案内",
};

// 料金はすべて税込（特商法表記 src/server/legal/tokushoho.ts と揃える）。
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
// 句ごとに分けて渡し、狭い幅でも句の途中（「税/込」など）で改行させない。
const trialNote = (fee: number) => [
  `${TRIAL_DAYS}日間無料・`,
  `${TRIAL_DAYS + 1}日目から`,
  `月額${fee.toLocaleString("ja-JP")}円（税込）・`,
  "いつでも解約可",
];

export default async function BillingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const auth = verifyToken(token, "billing");
  if (!auth.ok) {
    return (
      <Shell>
        <div className={styles.invalid}>
          <h1 className={styles.title}>リンクが無効です</h1>
          <p className={styles.lead}>
            お手数ですが、担当者へ新しいリンクの発行をご依頼ください。
          </p>
        </div>
      </Shell>
    );
  }

  const facility = await prisma.facility.findUnique({
    where: { id: auth.facilityId },
    select: { name: true },
  });
  if (!facility) notFound();

  const checkoutHref = (plan: "standard" | "pro") =>
    `/api/billing/checkout?token=${encodeURIComponent(token)}&type=trial&plan=${plan}`;
  const ctaLabel = `${TRIAL_DAYS}日間無料ではじめる`;

  return (
    <Shell>
      <header className={styles.header}>
        <p className={styles.eyebrow}>プランのご案内</p>
        <h1 className={styles.title}>{facility.name} さまのホームページ</h1>
        <p className={styles.lead}>
          ご登録いただくと<strong>編集が使い放題</strong>になり、ホームページを公開できます。
          まずは<strong>{TRIAL_DAYS}日間無料</strong>。体験中はいつでも無料で解約できます。
        </p>
      </header>

      <ul className={styles.plans} aria-label="料金プラン">
        <PlanCard
          name="無料プラン"
          price={yen(0)}
          isCurrent
          rows={[
            { label: "ホームページを見る", ok: true },
            { label: "AI編集（3回まで）", ok: true },
            { label: "編集し放題", ok: false },
            { label: "ホームページ公開", ok: false },
          ]}
        />
        <PlanCard
          name="通常プラン"
          price={yen(MONTHLY_FEE)}
          unit="/月（税込）"
          isRecommended
          rows={[
            { label: "編集し放題", ok: true },
            { label: "ホームページ公開", ok: true },
            { label: "プロに相談", ok: false },
          ]}
          cta={{ href: checkoutHref("standard"), label: ctaLabel, note: trialNote(MONTHLY_FEE) }}
        />
        <PlanCard
          name="上級プラン"
          price={yen(MONTHLY_FEE_PRO)}
          unit="/月（税込）"
          rows={[
            { label: "編集し放題", ok: true },
            { label: "ホームページ公開", ok: true },
            { label: "プロに相談できる", ok: true },
          ]}
          cta={{ href: checkoutHref("pro"), label: ctaLabel, note: trialNote(MONTHLY_FEE_PRO) }}
        />
      </ul>

      <section className={styles.assurance} aria-label="お支払いと解約について">
        <ul className={styles.assuranceList}>
          <li className={styles.assuranceItem}>
            <LockIcon />
            カード情報は決済会社（Stripe）が安全に処理し、当社では保存しません。
          </li>
          <li className={styles.assuranceItem}>
            <CircleCheckIcon />
            体験期間（{TRIAL_DAYS}日間）中に解約すれば、料金はかかりません。
          </li>
          <li className={styles.assuranceItem}>
            <GlobeIcon />
            解約後もホームページは公開されたまま残ります（編集のみ停止）。
          </li>
        </ul>
      </section>

      <p className={styles.note}>
        <InfoIcon size={16} />
        <span>
          プロによる編集の実作業は、ご依頼時のみ1回{PRO_EDIT_FEE.toLocaleString("ja-JP")}円（税込）、
          上級プランは{PRO_EDIT_FEE_PRO_PLAN.toLocaleString("ja-JP")}円（税込）です。
        </span>
      </p>
    </Shell>
  );
}

/** ページ全体の枠（本文＋特商法リンクのフッター）。 */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <div className={styles.container}>{children}</div>
      </main>
      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerInner}`}>
          <a href="/tokushoho" target="_blank" rel="noopener noreferrer" className={styles.footerLink}>
            特定商取引法に基づく表記
          </a>
          <span>合同会社絆</span>
        </div>
      </footer>
    </div>
  );
}

type PlanCardProps = {
  name: string;
  price: string;
  unit?: string;
  rows: { label: string; ok: boolean }[];
  isRecommended?: boolean;
  /** いま利用中のプラン。バッジを出し、登録ボタンは置かない。 */
  isCurrent?: boolean;
  /** 指定があれば、このプラン専用の登録ボタンをカード下端に出す（無料プランは指定しない）。 */
  cta?: { href: string; label: string; note: string[] };
};

function PlanCard({ name, price, unit, rows, isRecommended = false, isCurrent = false, cta }: PlanCardProps) {
  const cardClass = isRecommended ? `${styles.card} ${styles.cardRecommended}` : styles.card;
  return (
    <li className={cardClass}>
      <div className={styles.cardHead}>
        <h2 className={styles.planName}>{name}</h2>
        {isRecommended && <span className={styles.badge}>おすすめ</span>}
        {isCurrent && <span className={styles.badgeCurrent}>現在のプラン</span>}
      </div>
      <p className={styles.price}>
        <span className={styles.priceValue}>{price}</span>
        {unit && <span className={styles.priceUnit}>{unit}</span>}
      </p>
      <ul className={styles.features}>
        {rows.map((r) => (
          <li key={r.label} className={r.ok ? styles.feature : styles.featureOff}>
            {r.ok ? <CheckIcon /> : <XIcon />}
            <span>
              {r.label}
              {!r.ok && <span className={styles.srOnly}>（対象外）</span>}
            </span>
          </li>
        ))}
      </ul>
      {cta && (
        <div className={styles.cardFoot}>
          <a href={cta.href} className={isRecommended ? styles.cta : styles.ctaOutline}>
            {cta.label}
          </a>
          <p className={styles.ctaNote}>
            {cta.note.map((part) => (
              <span key={part}>{part}</span>
            ))}
          </p>
        </div>
      )}
    </li>
  );
}
