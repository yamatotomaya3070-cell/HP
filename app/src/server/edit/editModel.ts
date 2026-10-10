// AI編集モデルの抽象化。メール版(Phase 5)/エディタ版(Phase 4)が共有する。
// モデルは「現在の構造化データ＋事業所の自然文指示」から、ホワイトリスト操作(EditOp)の
// 提案を返す。実際の適用・検証は applyOps が担う（モデル出力は信用しない）。

import { type EditProposal, editProposalSchema } from "@/lib/editOps.js";
import type { SiteData } from "@/lib/siteData.js";

export interface ProposeEditInput {
  /** 現在の構造化データ。 */
  currentData: SiteData;
  /** 事業所からの自然文の編集指示（メール本文 or チャット）。 */
  instruction: string;
}

export interface EditModel {
  proposeEdits(input: ProposeEditInput): Promise<EditProposal>;
}

/** モデル呼び出しに関わる失敗（未設定・拒否・不正出力）。握りつぶさず上位へ。 */
export class EditModelError extends Error {
  constructor(
    message: string,
    readonly kind: "not_configured" | "refused" | "bad_output" | "api",
  ) {
    super(message);
    this.name = "EditModelError";
  }
}

export { buildSystemPrompt } from "./editPrompt.js";

/** 現在データと指示から user メッセージ本文を組み立てる。 */
export function buildUserMessage(input: ProposeEditInput): string {
  return [
    "# 現在の構造化データ(JSON)",
    "```json",
    JSON.stringify(input.currentData, null, 2),
    "```",
    "",
    "# 事業所からの編集指示",
    input.instruction,
    "",
    "上記を反映する ops と、事業所向けの message を JSON で返してください。",
  ].join("\n");
}

/** モデルの生テキスト出力から JSON を取り出し、EditProposal として検証する。 */
export function parseProposal(raw: string): EditProposal {
  const jsonText = extractJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new EditModelError("モデル出力をJSONとして解釈できません", "bad_output");
  }
  const result = editProposalSchema.safeParse(parsed);
  if (!result.success) {
    throw new EditModelError(
      `モデル出力が提案スキーマに適合しません: ${result.error.issues[0]?.message ?? ""}`,
      "bad_output",
    );
  }
  return result.data;
}

/** 前後の説明文やコードフェンスを含む出力から最初の JSON オブジェクトを抽出する。 */
function extractJson(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new EditModelError("モデル出力にJSONオブジェクトが見つかりません", "bad_output");
  }
  return body.slice(start, end + 1);
}
