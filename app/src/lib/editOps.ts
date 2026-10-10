// AI編集のホワイトリスト（仕様 STEP6・9）。
// AIは自由なJSONパッチではなく、この「操作語彙」だけを出力できる。
// これにより:
//   - 変更できるのは構造化データの許可フィールドのみ（テンプレのコードは対象外）
//   - slug / publishState / 他事業所 / スキーマ外キー は原理的に触れない
//   - 各操作は Zod で検証され、適用後に SiteData 全体を再検証する
// 事実項目(details)の設定は confirmed 化を伴う＝事業所本人が申告した事実として扱う。

import { z } from "zod";
import {
  SECTIONS,
  THEME_PRESETS,
  FONT_STYLES,
  listItemSchema,
  highlightSchema,
  flowStepSchema,
  photoSchema,
  hexColorSchema,
  customKeySchema,
  sectionRefSchema,
  tableRowSchema,
  faqSchema,
  newsSchema,
  buttonSchema,
} from "./siteData.js";

/** confirmed 化できる事実フィールド（詳細セクション）。 */
export const DETAIL_FIELDS = [
  "corpName",
  "address",
  "tel",
  "fax",
  "url",
  "email",
  "businessHours",
  "holidays",
  "accessTransport",
  "lunch",
  "wage",
] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

/** 写真の置き場所。 */
export const PHOTO_TARGETS = ["hero", "logo", "gallery", "section", "service", "work"] as const;
export type PhotoTarget = (typeof PHOTO_TARGETS)[number];

/** 次に届く写真の置き場所（「ロゴを入れたい」→写真待ち）。 */
export const photoSlotSchema = z.object({
  to: z.enum(PHOTO_TARGETS),
  section: customKeySchema.optional(),
  index: z.number().int().min(1).max(20).optional(),
});
export type PhotoSlot = z.infer<typeof photoSlotSchema>;

export const editOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set_hero"),
    headline: z.string().min(1).max(120).optional(),
    subheadline: z.string().max(200).optional(),
    catchCopy: z.string().max(300).optional(),
    ctaLabel: z.string().max(30).optional(),
    tagline: z.string().max(40).optional(),
  }),
  z.object({
    op: z.literal("set_about"),
    heading: z.string().max(80).optional(),
    body: z.array(z.string().max(1000)).max(6).optional(),
  }),
  z.object({
    op: z.literal("set_services"),
    heading: z.string().max(80).optional(),
    items: z.array(listItemSchema).max(20).optional(),
  }),
  z.object({
    op: z.literal("set_work_content"),
    heading: z.string().max(80).optional(),
    items: z.array(listItemSchema).max(20).optional(),
  }),
  // 事実項目を申告値で confirmed 化する。
  z.object({
    op: z.literal("set_detail"),
    field: z.enum(DETAIL_FIELDS),
    value: z.string().min(1).max(400),
  }),
  // 事実項目を未確認へ戻す（掲載取りやめ）。
  z.object({
    op: z.literal("clear_detail"),
    field: z.enum(DETAIL_FIELDS),
  }),
  // 固定項目以外の掲載項目（定員・対象・利用料 等）を追加/更新（label一致で上書き）。
  z.object({
    op: z.literal("set_detail_extra"),
    label: z.string().min(1).max(60),
    value: z.string().min(1).max(400),
  }),
  z.object({
    op: z.literal("remove_detail_extra"),
    label: z.string().min(1).max(60),
  }),
  z.object({
    op: z.literal("set_contact"),
    heading: z.string().max(80).optional(),
    note: z.string().max(600).optional(),
    ctaTitle: z.string().max(80).optional(),
    ctaBody: z.string().max(400).optional(),
    ctaLabel: z.string().max(40).optional(),
  }),
  // ヒーローのメインビジュアル（画像URL）。空文字で画像を外す。
  z.object({
    op: z.literal("set_hero_media"),
    image: z.string().max(1000),
    imageAlt: z.string().max(200).optional(),
  }),
  // ヒーロー下のバッジ（見学受付中/送迎相談可/昼食あり 等）。
  z.object({
    op: z.literal("set_highlights"),
    highlights: z.array(highlightSchema).max(4),
  }),
  // 一日の流れ。steps を与えると confirmed 化。
  z.object({
    op: z.literal("set_daily_flow"),
    heading: z.string().max(80).optional(),
    steps: z.array(flowStepSchema).max(8),
  }),
  // アクセス（地図の表示位置・補足）。mapQuery 空なら住所を使用。
  z.object({
    op: z.literal("set_access"),
    heading: z.string().max(80).optional(),
    mapQuery: z.string().max(300).optional(),
    note: z.string().max(400).optional(),
  }),
  // 写真を追加する（掲載は事業所の許可が前提）。section 指定で自由セクションへ、無ければギャラリーへ。
  z.object({
    op: z.literal("add_photo"),
    photo: photoSchema,
    section: customKeySchema.optional(),
  }),
  // ギャラリー写真を全置換／並べ替え。
  z.object({
    op: z.literal("set_gallery"),
    heading: z.string().max(80).optional(),
    photos: z.array(photoSchema).max(30),
  }),
  // AIで画像を生成して挿入する。target=hero はメインビジュアル、gallery はギャラリー追加。
  // prompt は人物なしの情景（作業道具・作品・室内・自然）。runEdit が生成→保存→URL化して
  // set_hero_media / add_photo に解決してから適用する。
  // target=section は section(自由セクションのキー)へ写真として追加。
  z.object({
    op: z.literal("generate_image"),
    target: z.enum(["hero", "gallery", "section"]),
    section: customKeySchema.optional(),
    prompt: z.string().min(1).max(400),
    alt: z.string().max(200).optional(),
  }),
  // 配色・書体。primary/accent は任意色(#RRGGBB)。preset だけ指定した場合は任意色を解除。
  z.object({
    op: z.literal("set_theme"),
    preset: z.enum(THEME_PRESETS).optional(),
    primary: hexColorSchema.optional(),
    accent: hexColorSchema.optional(),
    font: z.enum(FONT_STYLES).optional(),
  }),
  // 自由セクションを作成/更新（key一致で更新。与えたパーツだけ置換）。
  // 動画・料金表・FAQ・お知らせ・SNS/予約ボタン・求人・作品紹介など、固定枠に無い要望の受け皿。
  z.object({
    op: z.literal("upsert_section"),
    key: customKeySchema,
    heading: z.string().min(1).max(80).optional(),
    eyebrow: z.string().max(30).optional(),
    style: z.enum(["plain", "tinted"]).optional(),
    body: z.array(z.string().max(1000)).max(8).optional(),
    items: z.array(listItemSchema).max(12).optional(),
    rows: z.array(tableRowSchema).max(30).optional(),
    faqs: z.array(faqSchema).max(20).optional(),
    news: z.array(newsSchema).max(20).optional(),
    buttons: z.array(buttonSchema).max(6).optional(),
    photos: z.array(photoSchema).max(20).optional(),
    // 新規作成時の配置（このセクションの直後）。省略時はお問い合わせの直前。
    after: sectionRefSchema.optional(),
  }),
  z.object({
    op: z.literal("remove_section"),
    key: customKeySchema,
  }),
  // 動画を追加（YouTube / Vimeo のURL）。target=hero はメイン動画、section は自由セクションへ。
  z.object({
    op: z.literal("add_video"),
    target: z.enum(["hero", "section"]),
    section: customKeySchema.optional(),
    url: z.string().min(1).max(500),
    title: z.string().max(120).optional(),
  }),
  z.object({
    op: z.literal("remove_videos"),
    target: z.enum(["hero", "section"]),
    section: customKeySchema.optional(),
  }),
  // 既にサイト内にある写真（url一致）を別の場所へ移す。元の場所からは外す。
  // to=service/work は index 番目(1始まり)の項目の写真、section は自由セクションの写真欄。
  z.object({
    op: z.literal("place_photo"),
    url: z.string().min(1).max(1000),
    to: z.enum(PHOTO_TARGETS),
    section: customKeySchema.optional(),
    index: z.number().int().min(1).max(20).optional(),
  }),
  z.object({
    op: z.literal("remove_logo"),
  }),
  z.object({
    op: z.literal("reorder_sections"),
    order: z.array(sectionRefSchema),
  }),
  z.object({
    op: z.literal("set_section_visibility"),
    section: sectionRefSchema,
    visible: z.boolean(),
  }),
]);

export type EditOp = z.infer<typeof editOpSchema>;

/** モデル出力全体（操作リスト＋事業所向けの説明文）。 */
export const editProposalSchema = z.object({
  message: z.string().max(2000),
  ops: z.array(editOpSchema).max(30),
  // 自動では反映しきれない部分（担当者に引き継ぐ内容）。あれば運営へ通知する。
  // 「できません」で終わらせず、できる所は反映し、残りはここで人へ渡す。
  handoff: z.string().max(500).optional(),
  // 写真がまだ届いていない配置依頼。次にLINEで届いた写真をここへ置く。
  // 形が崩れていても提案全体は捨てない（写真待ちが無いだけ）。
  awaitPhoto: photoSlotSchema.optional().catch(undefined),
});
export type EditProposal = z.infer<typeof editProposalSchema>;

/** 操作の種類一覧（プロンプト提示用）。 */
export const OP_NAMES = [
  "set_hero",
  "set_hero_media",
  "set_highlights",
  "set_about",
  "set_services",
  "set_work_content",
  "set_daily_flow",
  "set_detail",
  "clear_detail",
  "set_detail_extra",
  "remove_detail_extra",
  "set_access",
  "add_photo",
  "set_gallery",
  "place_photo",
  "remove_logo",
  "generate_image",
  "add_video",
  "remove_videos",
  "upsert_section",
  "remove_section",
  "set_contact",
  "set_theme",
  "reorder_sections",
  "set_section_visibility",
] as const;
