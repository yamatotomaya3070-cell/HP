// LINEで届く「文字以外」（写真・動画・位置情報・ファイル・音声）をHPへ反映する。
// AIを介さず決まった操作を直接適用するが、料金プランの編集ゲート（解約後停止・無料枠）は通す。
// 動画は Vercel Blob が未設定なら保存できないため、受け取った旨を伝えて担当者へ引き継ぐ。

import { prisma } from "@/lib/db.js";
import { siteDataSchema } from "@/lib/siteData.js";
import type { EditOp, PhotoSlot } from "@/lib/editOps.js";
import { applyOps } from "@/server/edit/applyOps.js";
import { getEntitlement } from "@/server/billing/entitlement.js";
import { requireBlobStore, mediaKey } from "@/server/media/mediaStore.js";
import { getMessageMedia } from "./client.js";

/** LINEから受け取る動画の上限（関数のメモリと配信負荷を考慮）。 */
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
/** ヒアリング中に預かれる動画の本数。 */
export const MAX_DRAFT_VIDEOS = 2;
/** 受け付ける動画形式。 */
const VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);
/** 動画を載せる自由セクションのキー。 */
export const VIDEO_SECTION_KEY = "movie";

export type DirectApplyResult =
  | { status: "applied"; rejected: string[] }
  | { status: "no_change"; reason: string }
  | { status: "blocked"; blockedReason: "free_limit" | "canceled" | undefined };

/** 決まった操作をそのまま適用して新バージョンにする（編集ゲート付き）。
 *  AI編集と同じく EditRequest(applied) を残す＝無料枠の消費に数える。 */
export async function applyDirectOps(
  facilityId: string,
  ops: EditOp[],
  note: string,
): Promise<DirectApplyResult> {
  const entitlement = await getEntitlement(facilityId);
  if (!entitlement.canEdit) return { status: "blocked", blockedReason: entitlement.blockedReason };

  const site = await prisma.generatedSite.findFirst({
    where: { facilityId },
    orderBy: { createdAt: "asc" },
    include: { currentVersion: true },
  });
  if (!site?.currentVersion) return { status: "no_change", reason: "サイトが未生成です" };
  const parsed = siteDataSchema.safeParse(site.currentVersion.data);
  if (!parsed.success) return { status: "no_change", reason: "現行データが不正です" };

  const { data, appliedCount, rejected } = applyOps(parsed.data, ops);
  if (appliedCount === 0) {
    return { status: "no_change", reason: rejected[0]?.reason ?? "変更がありませんでした" };
  }
  await prisma.$transaction(async (tx) => {
    await tx.editRequest.create({
      data: {
        facilityId,
        channel: "line",
        rawInput: note,
        status: "applied",
        structured: { ops: ops as object[] },
      },
    });
    const v = await tx.siteVersion.create({
      data: { siteId: site.id, facilityId, data, origin: "manual", note },
      select: { id: true },
    });
    await tx.generatedSite.update({ where: { id: site.id }, data: { currentVersionId: v.id } });
  });
  return { status: "applied", rejected: rejected.map((r) => r.reason) };
}

/** 動画セクションが無ければ作り、そこへ動画を足す操作列。 */
export function videoOps(url: string, hasSection: boolean): EditOp[] {
  const ensure: EditOp[] = hasSection
    ? []
    : [
        {
          op: "upsert_section",
          key: VIDEO_SECTION_KEY,
          heading: "紹介動画",
          eyebrow: "MOVIE",
          after: "about",
        },
      ];
  return [...ensure, { op: "add_video", target: "section", section: VIDEO_SECTION_KEY, url }];
}

/** 現行サイトに動画セクションがあるか。 */
export async function hasVideoSection(facilityId: string): Promise<boolean> {
  const site = await prisma.generatedSite.findFirst({
    where: { facilityId },
    orderBy: { createdAt: "asc" },
    include: { currentVersion: true },
  });
  const parsed = siteDataSchema.safeParse(site?.currentVersion?.data);
  return parsed.success && parsed.data.customSections.some((c) => c.key === VIDEO_SECTION_KEY);
}

export type StoreVideoResult =
  | { status: "stored"; url: string }
  | { status: "not_configured" }
  | { status: "too_large_or_unavailable" };

/** LINEの動画を取得して Blob に保存する。 */
export async function storeLineVideo(
  messageId: string,
  facilityId: string | undefined,
): Promise<StoreVideoResult> {
  let store;
  try {
    store = requireBlobStore();
  } catch {
    return { status: "not_configured" };
  }
  const media = await getMessageMedia(messageId, MAX_VIDEO_BYTES);
  if (!media) return { status: "too_large_or_unavailable" };
  const contentType = media.contentType.split(";")[0].trim().toLowerCase();
  if (!VIDEO_TYPES.has(contentType)) return { status: "too_large_or_unavailable" };
  const saved = await store.put(media.bytes, contentType, mediaKey(`video-${facilityId ?? "draft"}`, contentType));
  return { status: "stored", url: saved.url };
}

/** 写真の置き場所を、返信文向けの日本語にする。 */
export function slotLabel(slot: PhotoSlot, sectionHeading?: string): string {
  switch (slot.to) {
    case "logo":
      return "ロゴ";
    case "hero":
      return "トップの大きい画像";
    case "gallery":
      return "写真欄";
    case "section":
      return sectionHeading ? `「${sectionHeading}」` : "追加したセクション";
    case "service":
      return `サービス内容の${slot.index ?? 1}つ目の写真`;
    case "work":
      return `作業内容の${slot.index ?? 1}つ目の写真`;
  }
}

/** 新しく届いた写真を写真欄に入れ、置き場所の指定があればそこへ移す操作列。 */
export function uploadedPhotoOps(url: string, slot: PhotoSlot | undefined): EditOp[] {
  const add: EditOp = { op: "add_photo", photo: { url, alt: "事業所の写真", caption: "" } };
  if (!slot || slot.to === "gallery") return [add];
  return [add, { op: "place_photo", url, to: slot.to, section: slot.section, index: slot.index }];
}

/** 位置情報 → アクセス欄の地図位置。 */
export function locationOps(address: string | undefined, title: string | undefined): EditOp[] {
  const query = (address || title || "").trim().slice(0, 300);
  return query ? [{ op: "set_access", mapQuery: query }] : [];
}
