// 自由セクション・動画・追加掲載項目まわりの適用ロジック（applyOps から呼ぶ純関数群）。
// いずれも不変更新。適用できない理由（未知のセクション・対応外URL）は OpRejection で返し、
// applyOps が「不採用＋理由」として記録する（黙って捨てない）。

import {
  type SiteData,
  type SectionRef,
  type CustomSection,
  type Video,
  type TableRow,
  customRef,
  videoSchema,
} from "@/lib/siteData.js";
import type { EditOp } from "@/lib/editOps.js";
import { parseVideoUrl } from "@/lib/videoEmbed.js";

/** 適用できない操作。message は事業所/運営に見せられる日本語。 */
export class OpRejection extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpRejection";
  }
}

type UpsertOp = Extract<EditOp, { op: "upsert_section" }>;

function emptySection(key: string, heading: string): CustomSection {
  return {
    key,
    heading,
    eyebrow: "",
    style: "plain",
    body: [],
    items: [],
    rows: [],
    faqs: [],
    news: [],
    videos: [],
    photos: [],
    buttons: [],
  };
}

/** 新しいセクションを layout に差し込む。after 指定が無ければ contact の直前。 */
function insertIntoOrder(order: SectionRef[], ref: SectionRef, after?: SectionRef): SectionRef[] {
  const without = order.filter((s) => s !== ref);
  const anchorIndex = after ? without.indexOf(after) : -1;
  if (anchorIndex >= 0) {
    return [...without.slice(0, anchorIndex + 1), ref, ...without.slice(anchorIndex + 1)];
  }
  const contactIndex = without.indexOf("contact");
  if (contactIndex >= 0) {
    return [...without.slice(0, contactIndex), ref, ...without.slice(contactIndex)];
  }
  return [...without, ref];
}

export function upsertSection(data: SiteData, op: UpsertOp): SiteData {
  const existing = data.customSections.find((s) => s.key === op.key);
  if (!existing && !op.heading) {
    throw new OpRejection(`新しいセクション「${op.key}」には見出しが必要です`);
  }
  const base = existing ?? emptySection(op.key, op.heading as string);
  const next: CustomSection = {
    ...base,
    heading: op.heading ?? base.heading,
    eyebrow: op.eyebrow ?? base.eyebrow,
    style: op.style ?? base.style,
    body: op.body ?? base.body,
    items: op.items ?? base.items,
    rows: op.rows ?? base.rows,
    faqs: op.faqs ?? base.faqs,
    news: op.news ?? base.news,
    buttons: op.buttons ?? base.buttons,
    photos: op.photos ?? base.photos,
  };
  const customSections = existing
    ? data.customSections.map((s) => (s.key === op.key ? next : s))
    : [...data.customSections, next];

  const ref = customRef(op.key);
  const inOrder = data.layout.sectionOrder.includes(ref);
  const sectionOrder =
    !inOrder || op.after
      ? insertIntoOrder(data.layout.sectionOrder, ref, op.after)
      : data.layout.sectionOrder;
  // 既存を更新したなら、隠していた場合も再表示する（「載せて」と言われた前提）。
  const hidden = data.layout.hidden.filter((s) => s !== ref);
  return { ...data, customSections, layout: { sectionOrder, hidden } };
}

export function removeSection(data: SiteData, key: string): SiteData {
  if (!data.customSections.some((s) => s.key === key)) {
    throw new OpRejection(`セクション「${key}」が見つかりません`);
  }
  const ref = customRef(key);
  return {
    ...data,
    customSections: data.customSections.filter((s) => s.key !== key),
    layout: {
      sectionOrder: data.layout.sectionOrder.filter((s) => s !== ref),
      hidden: data.layout.hidden.filter((s) => s !== ref),
    },
  };
}

function requireSection(data: SiteData, key: string | undefined): CustomSection {
  if (!key) throw new OpRejection("追加先のセクションが指定されていません");
  const section = data.customSections.find((s) => s.key === key);
  if (!section) throw new OpRejection(`セクション「${key}」が見つかりません`);
  return section;
}

function replaceSection(data: SiteData, next: CustomSection): SiteData {
  return {
    ...data,
    customSections: data.customSections.map((s) => (s.key === next.key ? next : s)),
  };
}

/** URL → 動画。YouTube/Vimeo、またはアップロード済みファイル(Blob)のみ。 */
export function toVideo(url: string, title = ""): Video {
  const embedded = parseVideoUrl(url, title);
  if (embedded) return embedded;
  const file = videoSchema.safeParse({ provider: "file", url: url.trim(), title });
  if (file.success) return file.data;
  throw new OpRejection(
    "この動画URLは埋め込めませんでした（YouTube・Vimeo のURL、またはLINEで動画ファイルを直接お送りください）",
  );
}

type AddVideoOp = Extract<EditOp, { op: "add_video" }>;

export function addVideo(data: SiteData, op: AddVideoOp): SiteData {
  const video = toVideo(op.url, op.title ?? "");
  if (op.target === "hero") {
    return { ...data, hero: { ...data.hero, video } };
  }
  const section = requireSection(data, op.section);
  return replaceSection(data, { ...section, videos: [...section.videos, video] });
}

type RemoveVideosOp = Extract<EditOp, { op: "remove_videos" }>;

export function removeVideos(data: SiteData, op: RemoveVideosOp): SiteData {
  if (op.target === "hero") return { ...data, hero: { ...data.hero, video: null } };
  const section = requireSection(data, op.section);
  return replaceSection(data, { ...section, videos: [] });
}

/** 自由セクションへ写真を1枚追加。 */
export function addSectionPhoto(
  data: SiteData,
  key: string,
  photo: CustomSection["photos"][number],
): SiteData {
  const section = requireSection(data, key);
  return replaceSection(data, { ...section, photos: [...section.photos, photo] });
}

/** 追加掲載項目を label 一致で上書き、無ければ末尾に追加。 */
export function setDetailExtra(data: SiteData, row: TableRow): SiteData {
  const exists = data.details.extra.some((r) => r.label === row.label);
  const extra = exists
    ? data.details.extra.map((r) => (r.label === row.label ? row : r))
    : [...data.details.extra, row];
  return { ...data, details: { ...data.details, extra } };
}

export function removeDetailExtra(data: SiteData, label: string): SiteData {
  if (!data.details.extra.some((r) => r.label === label)) {
    throw new OpRejection(`掲載項目「${label}」が見つかりません`);
  }
  return {
    ...data,
    details: { ...data.details, extra: data.details.extra.filter((r) => r.label !== label) },
  };
}

/** 配色・書体。preset のみ指定なら任意色を解除してプリセットへ戻す。 */
export function setTheme(data: SiteData, op: Extract<EditOp, { op: "set_theme" }>): SiteData {
  const resetCustom = op.preset !== undefined && op.primary === undefined && op.accent === undefined;
  const theme: SiteData["theme"] = {
    preset: op.preset ?? data.theme.preset,
    font: op.font ?? data.theme.font,
    ...(resetCustom
      ? {}
      : {
          ...(op.primary ?? data.theme.primary ? { primary: op.primary ?? data.theme.primary } : {}),
          ...(op.accent ?? data.theme.accent ? { accent: op.accent ?? data.theme.accent } : {}),
        }),
  };
  return { ...data, theme };
}
