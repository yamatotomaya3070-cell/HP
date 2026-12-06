// 全国一斉の案内メール（方式B＝事業所専用HPを付けない共通文面）の組み立て。
// 誘導先は LINE 友だち追加とサービス案内ページ。料金は実際の体系（体験→月額）を正直に書く。
// 特定電子メール法: 送信者名・住所・連絡先・配信停止リンクを必ず含める（住所が無ければ組み立てない）。
// 純関数（DB・ネットワーク非依存）。

import { MONTHLY_FEE, TRIAL_DAYS } from "@/server/billing/pricing.js";
import { type SalesSender } from "./composeSales.js";

/** LINE 公式アカウント「福祉パートナー｜HP作成」の友だち追加URL。 */
export const LINE_ADD_FRIEND_URL = "https://line.me/R/ti/p/@324jnxlq";

export interface BroadcastEmailCtx {
  facilityName: string;
  /** サービス案内ページ（トップ）のURL。 */
  serviceUrl: string;
  unsubscribeUrl: string;
  sender: SalesSender;
  lineUrl?: string;
}

export class BroadcastComposeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BroadcastComposeError";
  }
}

/** 特定電子メール法の表示事項が揃っているか検証する。揃っていなければ throw。 */
export function assertSenderComplete(sender: SalesSender): void {
  const missing = [
    ...(sender.orgName?.trim() ? [] : ["送信者名"]),
    ...(sender.address?.trim() ? [] : ["住所(MAIL_SENDER_ADDRESS)"]),
    ...(sender.contact?.trim() ? [] : ["連絡先(MAIL_SENDER_CONTACT)"]),
  ];
  if (missing.length > 0) {
    throw new BroadcastComposeError(`送信者情報が不足しています: ${missing.join("・")}`);
  }
}

export function composeBroadcastEmail(ctx: BroadcastEmailCtx): { subject: string; text: string } {
  assertSenderComplete(ctx.sender);
  const lineUrl = ctx.lineUrl ?? LINE_ADD_FRIEND_URL;
  const fee = MONTHLY_FEE.toLocaleString("ja-JP");

  const lines = [
    `${ctx.facilityName} ご担当者様`,
    "",
    "突然のご連絡失礼いたします。",
    `${ctx.sender.orgName}の「福祉パートナー」と申します。`,
    "WAM NET で公開されているご連絡先あてに、就労継続支援B型事業所さま向けのご案内をお送りしております。",
    "",
    "■ こんなお悩みはありませんか",
    "・ホームページが無い、または古いまま更新できていない",
    "・作り直したいが、業者に頼むと費用も手間もかかる",
    "",
    "■ 福祉パートナーでできること",
    "LINEで事業所のことをいくつかお答えいただくだけで、AIがホームページを作ります。",
    "公開後も「送迎ありに直して」「作業風景の写真を載せて」とLINEで送るだけで修正できます。",
    "専門知識やパソコン作業は必要ありません。",
    "",
    "■ ご利用の流れと料金",
    "1. LINEで友だち追加（無料）",
    "2. 質問に答えると、ホームページのサンプルができます（無料・AI編集3回まで）",
    `3. 公開する場合は、${TRIAL_DAYS}日間の無料体験のあと月額${fee}円（税込）`,
    "   ※体験開始時にクレジットカードのご登録が必要です。体験期間中に解約すれば料金はかかりません。",
    "",
    "▼ LINEで友だち追加",
    lineUrl,
    "",
    "▼ サービスの詳細・料金",
    ctx.serviceUrl,
    "",
    "ご不明な点は、このメールにご返信ください。",
    "",
    "――――――――――――――",
    `送信者: ${ctx.sender.orgName}`,
    `所在地: ${ctx.sender.address}`,
    `連絡先: ${ctx.sender.contact}`,
    "",
    "今後このようなご案内が不要な場合は、下記より配信を停止できます。",
    ctx.unsubscribeUrl,
  ];

  return {
    subject: `【${ctx.facilityName}さま】LINEで答えるだけでホームページができるサービスのご案内`,
    text: lines.join("\n"),
  };
}
