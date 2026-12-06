import { describe, it, expect } from "vitest";
import {
  composeBroadcastEmail,
  BroadcastComposeError,
  LINE_ADD_FRIEND_URL,
} from "@/server/mail/composeBroadcast.js";
import { planRecipients, normalizeEmail } from "@/server/mail/runBroadcast.js";
import { MONTHLY_FEE, TRIAL_DAYS } from "@/server/billing/pricing.js";

const sender = { orgName: "合同会社絆", address: "奈良県奈良市…", contact: "info@example.com" };
const ctx = {
  facilityName: "テスト事業所",
  serviceUrl: "https://example.com/",
  unsubscribeUrl: "https://example.com/unsubscribe/tok",
  sender,
};

describe("一斉案内メール本文", () => {
  it("宛名・LINE友だち追加・サービスURL・配信停止リンクを含む", () => {
    const { subject, text } = composeBroadcastEmail(ctx);
    expect(subject).toContain("テスト事業所");
    expect(text).toContain("テスト事業所 ご担当者様");
    expect(text).toContain(LINE_ADD_FRIEND_URL);
    expect(text).toContain(ctx.serviceUrl);
    expect(text).toContain(ctx.unsubscribeUrl);
  });

  it("実際の料金（体験日数・月額）を書き、『無料で作る』とは書かない", () => {
    const { text } = composeBroadcastEmail(ctx);
    expect(text).toContain(`${TRIAL_DAYS}日間の無料体験`);
    expect(text).toContain(`月額${MONTHLY_FEE.toLocaleString("ja-JP")}円（税込）`);
    expect(text).not.toContain("無料でお作り");
  });

  it("送信者名・住所・連絡先を表示する（特定電子メール法）", () => {
    const { text } = composeBroadcastEmail(ctx);
    expect(text).toContain("送信者: 合同会社絆");
    expect(text).toContain("所在地: 奈良県奈良市…");
    expect(text).toContain("連絡先: info@example.com");
  });

  it("住所が空なら組み立てずにエラーにする", () => {
    expect(() => composeBroadcastEmail({ ...ctx, sender: { ...sender, address: "" } })).toThrow(
      BroadcastComposeError,
    );
    expect(() => composeBroadcastEmail({ ...ctx, sender: { ...sender, contact: undefined } })).toThrow(
      /連絡先/,
    );
  });
});

describe("送信先の決定", () => {
  it("アドレスを正規化し、不正なものは除く", () => {
    expect(normalizeEmail("  Foo@Example.COM ")).toBe("foo@example.com");
    expect(normalizeEmail("")).toBeNull();
    expect(normalizeEmail("not-an-email")).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
  });

  it("同じアドレスは1通にまとめ、全事業所IDを保持する", () => {
    const plan = planRecipients(
      [
        { id: "a", name: "A", email: "x@example.com" },
        { id: "b", name: "B", email: "X@example.com " },
        { id: "c", name: "C", email: "y@example.com" },
      ],
      new Set(),
      10,
    );
    expect(plan).toHaveLength(2);
    expect(plan[0]).toMatchObject({ email: "x@example.com", facilityIds: ["a", "b"] });
    expect(plan[0]?.primary.id).toBe("a");
  });

  it("配信停止・送信済みアドレスを除き、上限で切る", () => {
    const plan = planRecipients(
      [
        { id: "a", name: "A", email: "stop@example.com" },
        { id: "b", name: "B", email: "b@example.com" },
        { id: "c", name: "C", email: "c@example.com" },
        { id: "d", name: "D", email: "bad" },
      ],
      new Set(["stop@example.com"]),
      1,
    );
    expect(plan.map((p) => p.email)).toEqual(["b@example.com"]);
  });

  it("上限0以下なら空", () => {
    expect(planRecipients([{ id: "a", name: "A", email: "a@example.com" }], new Set(), 0)).toEqual([]);
  });
});
