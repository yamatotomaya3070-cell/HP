// 担当者（運営）への引き継ぎ。AIが自動で反映しきれない要望を「できません」で終わらせず、
// 監査ログに残し、運営のLINEへ通知する。LINE・メール・編集画面のどの経路からも使う。

import { prisma } from "@/lib/db.js";

export interface EscalationInput {
  /** 未確定（紐付け前の本人確認待ちなど）なら null。 */
  facilityId: string | null;
  /** 事業所の依頼本文、または引き継ぐ内容。 */
  text: string;
  /** どの経路から来たか（通知文に出す）。 */
  channel: "line" | "email" | "editor";
  /** LINE経由なら送信者のLINEユーザーID。 */
  lineUserId?: string;
}

/** 引き継ぎを記録し、運営へ通知する。通知失敗で本処理を止めない（ログに残す）。 */
export async function escalateToStaff(input: EscalationInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      facilityId: input.facilityId,
      action: input.channel === "line" ? "line.escalation" : "edit.handoff",
      actor: "facility",
      after: { channel: input.channel, lineUserId: input.lineUserId ?? null, text: input.text },
    },
  });

  const operator = process.env.LINE_OPERATOR_USER_ID;
  if (!operator) return;
  try {
    const { pushText } = await import("@/server/line/client.js");
    const who = input.facilityId
      ? `事業所ID ${input.facilityId}`
      : `未紐付け（LINE ${input.lineUserId ?? "不明"}）`;
    await pushText(operator, [`【要対応・${input.channel}】${who}\n内容: ${input.text}`]);
  } catch (e) {
    console.log(`運営への通知に失敗（記録は済み）: ${(e as Error).message}`);
  }
}
