// 写真の置き場所の付け替え（「この写真をロゴに」「3枚目をトップに」「作業内容の2つ目に」）。
// 動かせるのは既にサイト内にある写真だけ（url 一致）＝AIが外部の画像URLを持ち込む経路にはしない。
// 元の場所からは外して、指定先へ置く（不変更新）。

import type { SiteData, Photo, ListItem } from "@/lib/siteData.js";
import type { EditOp } from "@/lib/editOps.js";
import { OpRejection } from "./customSectionOps.js";

type PlaceOp = Extract<EditOp, { op: "place_photo" }>;

/** サイト内の写真リスト（写真欄＋自由セクション）から url 一致の写真情報を探す。 */
function findPhoto(data: SiteData, url: string): Photo | null {
  const lists = [data.gallery.photos, ...data.customSections.map((c) => c.photos)];
  for (const list of lists) {
    const hit = list.find((p) => p.url === url);
    if (hit) return hit;
  }
  return null;
}

/** サイトのどこかでこの写真が使われているか。 */
export function siteHasPhoto(data: SiteData, url: string): boolean {
  if (findPhoto(data, url)) return true;
  if (data.hero.image === url || data.hero.logo === url) return true;
  return [...data.services.items, ...data.workContent.items].some((i) => i.image === url);
}

function clearItemImage(items: ListItem[], url: string): ListItem[] {
  return items.map((i) => (i.image === url ? { ...i, image: "" } : i));
}

/** 写真をサイト内のすべての置き場所から外す。 */
function detach(data: SiteData, url: string): SiteData {
  const isHero = data.hero.image === url;
  return {
    ...data,
    hero: {
      ...data.hero,
      image: isHero ? "" : data.hero.image,
      imageAlt: isHero ? "" : data.hero.imageAlt,
      logo: data.hero.logo === url ? "" : data.hero.logo,
    },
    services: { ...data.services, items: clearItemImage(data.services.items, url) },
    workContent: { ...data.workContent, items: clearItemImage(data.workContent.items, url) },
    gallery: { ...data.gallery, photos: data.gallery.photos.filter((p) => p.url !== url) },
    customSections: data.customSections.map((c) => ({
      ...c,
      photos: c.photos.filter((p) => p.url !== url),
    })),
  };
}

function setItemImage(items: ListItem[], index: number | undefined, url: string, label: string): ListItem[] {
  const i = (index ?? 1) - 1;
  if (!items[i]) throw new OpRejection(`${label}の${i + 1}つ目の項目が見つかりません`);
  return items.map((item, n) => (n === i ? { ...item, image: url } : item));
}

export function placePhoto(data: SiteData, op: PlaceOp): SiteData {
  if (!siteHasPhoto(data, op.url)) {
    throw new OpRejection("指定された写真がホームページ内に見つかりません");
  }
  const photo: Photo = findPhoto(data, op.url) ?? { url: op.url, alt: "", caption: "" };
  const base = detach(data, op.url);

  switch (op.to) {
    case "hero":
      return { ...base, hero: { ...base.hero, image: op.url, imageAlt: photo.alt } };
    case "logo":
      return { ...base, hero: { ...base.hero, logo: op.url } };
    case "gallery":
      return { ...base, gallery: { ...base.gallery, photos: [...base.gallery.photos, photo] } };
    case "section": {
      const key = op.section;
      if (!key || !base.customSections.some((c) => c.key === key)) {
        throw new OpRejection(`セクション「${key ?? "未指定"}」が見つかりません`);
      }
      return {
        ...base,
        customSections: base.customSections.map((c) =>
          c.key === key ? { ...c, photos: [...c.photos, photo] } : c,
        ),
      };
    }
    case "service":
      return {
        ...base,
        services: { ...base.services, items: setItemImage(base.services.items, op.index, op.url, "サービス内容") },
      };
    case "work":
      return {
        ...base,
        workContent: {
          ...base.workContent,
          items: setItemImage(base.workContent.items, op.index, op.url, "作業内容"),
        },
      };
  }
}

export function removeLogo(data: SiteData): SiteData {
  return { ...data, hero: { ...data.hero, logo: "" } };
}
