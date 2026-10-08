// 特定商取引法に基づく表記の内容。料金・体験日数は pricing.ts の定数から作り、画面表示とのずれを防ぐ。
// 未確定の事業者情報は、法が認める「請求があれば遅滞なく開示する」旨の記載にする（特商法11条ただし書き）。

import {
  MONTHLY_FEE,
  MONTHLY_FEE_PRO,
  PRO_EDIT_FEE,
  PRO_EDIT_FEE_PRO_PLAN,
  TRIAL_DAYS,
} from "@/server/billing/pricing.js";

export const DISCLOSE_ON_REQUEST = "ご請求があった場合には、遅滞なく開示いたします。";

export interface SellerInfo {
  seller: string;
  /** 運営統括責任者（例: 代表社員 山田太郎）。 */
  representative?: string;
  address?: string;
  phone?: string;
  email: string;
}

/** 公開する事業者情報。確定したらここを埋める（空欄は「請求により開示」表記になる）。 */
export const SELLER_INFO: SellerInfo = {
  seller: "合同会社絆",
  representative: undefined,
  address: undefined,
  phone: undefined,
  email: process.env.MAIL_SENDER_CONTACT?.trim() || "info@fukushi-partner.com",
};

export interface TokushohoRow {
  label: string;
  value: string;
}

const yen = (n: number): string => `${n.toLocaleString()}円`;

export function buildTokushohoRows(info: SellerInfo): TokushohoRow[] {
  return [
    { label: "販売事業者", value: info.seller },
    { label: "運営統括責任者", value: info.representative ?? DISCLOSE_ON_REQUEST },
    { label: "所在地", value: info.address ?? DISCLOSE_ON_REQUEST },
    { label: "電話番号", value: info.phone ?? DISCLOSE_ON_REQUEST },
    { label: "メールアドレス", value: `${info.email}（お問い合わせはメールにて承ります）` },
    {
      label: "販売価格",
      value: [
        `通常プラン：月額${yen(MONTHLY_FEE)}（税込）`,
        `上級プラン：月額${yen(MONTHLY_FEE_PRO)}（税込）`,
        `プロによる編集作業（ご依頼時のみ）：1回${yen(PRO_EDIT_FEE)}（税込）、上級プランは${yen(PRO_EDIT_FEE_PRO_PLAN)}（税込）`,
      ].join("\n"),
    },
    {
      label: "商品代金以外の必要料金",
      value: [
        "インターネット接続に必要な通信料は、お客様のご負担となります。",
        "独自ドメインで公開される場合、ドメインの取得・維持費用はお客様のご負担となります。",
      ].join("\n"),
    },
    { label: "お支払い方法", value: "クレジットカード（決済は Stripe が処理し、当社ではカード情報を保存しません）" },
    {
      label: "お支払い時期",
      value: `お申し込み時にカードをご登録いただき、${TRIAL_DAYS}日間の無料体験が終了した日に初回の月額料金を請求します。以後、毎月同じ日に自動で請求します。`,
    },
    { label: "サービスの提供時期", value: "カードのご登録完了後、ただちにご利用いただけます。" },
    {
      label: "解約・返金について",
      value: [
        "「お支払い・解約の管理」ページから、いつでも解約できます。",
        "無料体験期間中に解約された場合、料金は発生しません。",
        "解約はお支払い済みの期間の末日に反映され、それまではご利用いただけます。お支払い済みの料金の日割り返金はいたしません。",
        "解約後もホームページの公開は続きます（AIによる編集のみ停止します）。",
      ].join("\n"),
    },
    { label: "動作環境", value: "最新版の Google Chrome、Safari、Microsoft Edge 等のブラウザ" },
  ];
}
