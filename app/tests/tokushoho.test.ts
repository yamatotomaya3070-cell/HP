import { describe, it, expect } from "vitest";
import { buildTokushohoRows, DISCLOSE_ON_REQUEST } from "@/server/legal/tokushoho.js";
import { MONTHLY_FEE, MONTHLY_FEE_PRO, TRIAL_DAYS } from "@/server/billing/pricing.js";

function valueOf(rows: { label: string; value: string }[], label: string): string {
  const row = rows.find((r) => r.label === label);
  if (!row) throw new Error(`項目がありません: ${label}`);
  return row.value;
}

describe("特定商取引法に基づく表記", () => {
  const full = {
    seller: "合同会社絆",
    representative: "代表社員 山田太郎",
    address: "奈良県大和高田市1-1",
    phone: "0745-00-0000",
    email: "info@example.com",
  };

  it("法定の主要項目をすべて含む", () => {
    const labels = buildTokushohoRows(full).map((r) => r.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "販売事業者",
        "運営統括責任者",
        "所在地",
        "電話番号",
        "メールアドレス",
        "販売価格",
        "商品代金以外の必要料金",
        "お支払い方法",
        "お支払い時期",
        "サービスの提供時期",
        "解約・返金について",
      ]),
    );
  });

  it("料金と体験日数は料金定数から表示する（表記ずれ防止）", () => {
    const rows = buildTokushohoRows(full);
    expect(valueOf(rows, "販売価格")).toContain(MONTHLY_FEE.toLocaleString());
    expect(valueOf(rows, "販売価格")).toContain(MONTHLY_FEE_PRO.toLocaleString());
    expect(valueOf(rows, "お支払い時期")).toContain(`${TRIAL_DAYS}日間`);
  });

  it("未確定の項目は「請求があれば開示」の文言にする", () => {
    const rows = buildTokushohoRows({ seller: "合同会社絆", email: "info@example.com" });
    expect(valueOf(rows, "運営統括責任者")).toBe(DISCLOSE_ON_REQUEST);
    expect(valueOf(rows, "所在地")).toBe(DISCLOSE_ON_REQUEST);
    expect(valueOf(rows, "電話番号")).toBe(DISCLOSE_ON_REQUEST);
  });

  it("確定している項目はそのまま表示する", () => {
    const rows = buildTokushohoRows(full);
    expect(valueOf(rows, "所在地")).toBe(full.address);
    expect(valueOf(rows, "電話番号")).toBe(full.phone);
  });
});
