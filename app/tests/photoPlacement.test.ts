import { describe, it, expect } from "vitest";
import { applyOps } from "@/server/edit/applyOps.js";
import { buildInitialSiteData } from "@/server/generate/buildInitialSiteData.js";
import { siteDataSchema, type SiteData } from "@/lib/siteData.js";
import { parseProposal } from "@/server/edit/editModel.js";
import { buildSystemPrompt } from "@/server/edit/editPrompt.js";
import { uploadedPhotoOps, slotLabel } from "@/server/line/lineMedia.js";

const A = "https://x.public.blob.vercel-storage.com/a.jpg";
const B = "https://x.public.blob.vercel-storage.com/b.jpg";

function withPhotos(): SiteData {
  const data = buildInitialSiteData({
    name: "テスト事業所",
    corpName: "株式会社テスト",
    address: "奈良県奈良市1-2-3",
    prefecture: "奈良県",
    tel: "0742-00-0000",
  });
  return {
    ...data,
    workContent: {
      ...data.workContent,
      state: "confirmed",
      items: [
        { title: "軽作業", description: "", image: "" },
        { title: "手芸", description: "", image: "" },
      ],
    },
    gallery: {
      ...data.gallery,
      photos: [
        { url: A, alt: "作業の様子", caption: "" },
        { url: B, alt: "外観", caption: "" },
      ],
    },
  };
}

describe("ロゴ", () => {
  it("ロゴ項目の無い既存データも読める", () => {
    const legacy = JSON.parse(JSON.stringify(withPhotos()));
    delete legacy.hero.logo;
    expect(siteDataSchema.parse(legacy).hero.logo).toBe("");
  });

  it("写真欄の写真をロゴにすると、写真欄からは外れる", () => {
    const { data, appliedCount } = applyOps(withPhotos(), [{ op: "place_photo", url: A, to: "logo" }]);
    expect(appliedCount).toBe(1);
    expect(data.hero.logo).toBe(A);
    expect(data.gallery.photos.map((p) => p.url)).toEqual([B]);
  });

  it("remove_logo でロゴを外せる", () => {
    const placed = applyOps(withPhotos(), [{ op: "place_photo", url: A, to: "logo" }]).data;
    expect(applyOps(placed, [{ op: "remove_logo" }]).data.hero.logo).toBe("");
  });
});

describe("写真の移動（place_photo）", () => {
  it("トップの画像へ移すと alt も引き継ぐ", () => {
    const { data } = applyOps(withPhotos(), [{ op: "place_photo", url: B, to: "hero" }]);
    expect(data.hero.image).toBe(B);
    expect(data.hero.imageAlt).toBe("外観");
    expect(data.gallery.photos).toHaveLength(1);
  });

  it("作業内容の2つ目の項目へ置ける", () => {
    const { data } = applyOps(withPhotos(), [{ op: "place_photo", url: A, to: "work", index: 2 }]);
    expect(data.workContent.items[1].image).toBe(A);
    expect(data.workContent.items[0].image).toBe("");
  });

  it("トップから写真欄へ戻せる（元の場所は空になる）", () => {
    const top = applyOps(withPhotos(), [{ op: "place_photo", url: B, to: "hero" }]).data;
    const { data } = applyOps(top, [{ op: "place_photo", url: B, to: "gallery" }]);
    expect(data.hero.image).toBe("");
    expect(data.gallery.photos.map((p) => p.url)).toEqual([A, B]);
  });

  it("自由セクションへ置ける", () => {
    const { data, rejected } = applyOps(withPhotos(), [
      { op: "upsert_section", key: "works", heading: "作品紹介" },
      { op: "place_photo", url: A, to: "section", section: "works" },
    ]);
    expect(rejected).toEqual([]);
    expect(data.customSections[0].photos.map((p) => p.url)).toEqual([A]);
  });

  it("サイトに無い画像URLは持ち込めない（理由付きで不採用）", () => {
    const { appliedCount, rejected } = applyOps(withPhotos(), [
      { op: "place_photo", url: "https://evil.example.com/x.png", to: "logo" },
    ]);
    expect(appliedCount).toBe(0);
    expect(rejected[0].reason).toContain("見つかりません");
  });

  it("存在しない項目番号は理由付きで不採用", () => {
    const { rejected } = applyOps(withPhotos(), [{ op: "place_photo", url: A, to: "work", index: 5 }]);
    expect(rejected[0].reason).toContain("5つ目");
  });
});

describe("LINEで届いた写真の置き場所", () => {
  it("写真待ちがロゴなら、追加してロゴへ移す", () => {
    const C = "https://x.public.blob.vercel-storage.com/c.jpg";
    const { data, rejected } = applyOps(withPhotos(), uploadedPhotoOps(C, { to: "logo" }));
    expect(rejected).toEqual([]);
    expect(data.hero.logo).toBe(C);
    expect(data.gallery.photos.map((p) => p.url)).toEqual([A, B]);
  });

  it("写真待ちが無ければ写真欄に追加するだけ", () => {
    expect(uploadedPhotoOps(A, undefined)).toHaveLength(1);
  });

  it("置き場所を日本語で言える", () => {
    expect(slotLabel({ to: "logo" })).toBe("ロゴ");
    expect(slotLabel({ to: "work", index: 2 })).toBe("作業内容の2つ目の写真");
  });
});

describe("AIの写真待ち（awaitPhoto）", () => {
  it("提案に awaitPhoto を含められる", () => {
    const p = parseProposal('{"message":"ロゴを送ってください","ops":[],"awaitPhoto":{"to":"logo"}}');
    expect(p.awaitPhoto).toEqual({ to: "logo" });
  });

  it("awaitPhoto の形が崩れていても提案全体は捨てない", () => {
    const p = parseProposal('{"message":"ok","ops":[],"awaitPhoto":{"to":"banner"}}');
    expect(p.awaitPhoto).toBeUndefined();
    expect(p.message).toBe("ok");
  });

  it("プロンプトに写真の移動とロゴの案内がある", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toContain("place_photo");
    expect(prompt).toContain("awaitPhoto");
    expect(prompt).toContain("[直前に送られた写真]");
  });
});
