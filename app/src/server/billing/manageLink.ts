// 「お支払い・解約の管理」リンク（事業所専用）。申し込み完了画面・体験終了のお知らせ・CLI で共通に使う。
// 契約者がいつでも解約できるよう、有効期限は長め（1年）にする。

import { issueToken } from "@/lib/tokens.js";

const MANAGE_LINK_TTL_SECONDS = 60 * 60 * 24 * 365;

export function issueManageToken(facilityId: string): string {
  return issueToken(facilityId, "manage", MANAGE_LINK_TTL_SECONDS);
}

export function manageLinkFor(facilityId: string, baseUrl: string): string {
  return `${baseUrl}/billing/manage/${issueManageToken(facilityId)}`;
}
