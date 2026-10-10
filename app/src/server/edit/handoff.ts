// 「できません」で終わらせないための結果整理（純関数）。
// AIの提案のうち反映できなかった部分（不採用op・画像生成失敗・AI自身が引き継ぎを宣言した部分）を
// 1つの「担当者へ引き継ぐ内容」にまとめ、事業所向けメッセージに一言添える。

export interface HandoffInput {
  /** AIが宣言した引き継ぎ内容。 */
  modelHandoff?: string;
  /** applyOps で不採用になった操作の理由。 */
  rejectedReasons: string[];
  /** 画像生成に失敗した内容。 */
  imageFailures: string[];
}

/** 引き継ぐ内容（無ければ null）。運営への通知文に使う。 */
export function collectHandoff(input: HandoffInput): string | null {
  const parts = [
    input.modelHandoff?.trim() || null,
    ...input.rejectedReasons.map((r) => `自動反映できず: ${r}`),
    ...input.imageFailures.map((f) => `画像生成に失敗: ${f}`),
  ].filter((p): p is string => !!p);
  return parts.length > 0 ? parts.join("\n") : null;
}

/** 事業所向けメッセージに、担当者が引き継ぐ旨を添える。 */
export function withHandoffNotice(message: string, applied: boolean): string {
  const notice = applied
    ? "一部はこの場で反映できなかったため、担当者が確認してご連絡します。"
    : "このご要望は担当者に引き継ぎました。確認してご連絡します。";
  return [message.trim(), notice].filter(Boolean).join("\n");
}
