import { describe, it, expect } from "vitest";
import { applyOps } from "@/server/edit/applyOps.js";
import { buildInitialSiteData } from "@/server/generate/buildInitialSiteData.js";
import { siteDataSchema } from "@/lib/siteData.js";
import { parseVideoUrl, videoEmbedSrc } from "@/lib/videoEmbed.js";
import { themeStyleVars, readablePrimary } from "@/lib/themeColors.js";
import { collectHandoff, withHandoffNotice } from "@/server/edit/handoff.js";
import { orderedSections } from "@/lib/sectionOrder.js";
import { parseProposal } from "@/server/edit/editModel.js";
import { buildSystemPrompt } from "@/server/edit/editPrompt.js";

function base() {
  return buildInitialSiteData({
    name: "テスト事業所",
    corpName: "株式会社テスト",
    address: "奈良県奈良市1-2-3",
    prefecture: "奈良県",
    tel: "0742-00-0000",
  });
}

describe("後方互換", () => {
  it("新項目の無い既存DBデータもそのまま読める（defaultで補完）", () => {
    const legacy = JSON.parse(JSON.stringify(base()));
    delete legacy.customSections;
    delete legacy.hero.ctaLabel;
    delete legacy.hero.tagline;
    delete legacy.hero.video;
    delete legacy.details.extra;
    delete legacy.theme.font;
    const parsed = siteDataSchema.parse(legacy);
    expect(parsed.customSections).toEqual([]);
    expect(parsed.details.extra).toEqual([]);
    expect(parsed.theme.font).toBe("gothic");
    expect(parsed.hero.video).toBeNull();
  });
});

describe("任意カラー・書体", () => {
  it("set_theme で #RRGGBB の任意色と書体を設定できる", () => {
    const { data, appliedCount } = applyOps(base(), [
      { op: "set_theme", primary: "#f2b705", font: "rounded" },
    ]);
    expect(appliedCount).toBe(1);
    expect(data.theme.primary).toBe("#f2b705");
    expect(data.theme.font).toBe("rounded");
  });

  it("CSSに埋めるため #RRGGBB 以外の値は拒否する", () => {
    const { appliedCount, rejected } = applyOps(base(), [
      { op: "set_theme", primary: "red; background:url(x)" },
    ]);
    expect(appliedCount).toBe(0);
    expect(rejected).toHaveLength(1);
  });

  it("preset だけ指定すると任意色を解除してプリセットに戻る", () => {
    const colored = applyOps(base(), [{ op: "set_theme", primary: "#3aa8d8" }]).data;
    const { data } = applyOps(colored, [{ op: "set_theme", preset: "orange" }]);
    expect(data.theme.preset).toBe("orange");
    expect(data.theme.primary).toBeUndefined();
  });

  it("書体だけ変えても任意色は残る", () => {
    const colored = applyOps(base(), [{ op: "set_theme", primary: "#3aa8d8" }]).data;
    const { data } = applyOps(colored, [{ op: "set_theme", font: "mincho" }]);
    expect(data.theme.primary).toBe("#3aa8d8");
  });

  it("明るすぎる色（黄色）は白文字が読める濃さまで沈める", () => {
    const yellow = "#f2b705";
    const adjusted = readablePrimary(yellow);
    expect(adjusted).not.toBe(yellow);
    const vars = themeStyleVars({ preset: "green", primary: yellow, font: "gothic" });
    expect(vars?.["--primary"]).toBe(adjusted);
    expect(vars?.["--tint"]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("任意色が無ければ CSS 変数は出さない（プリセットのCSSを使う）", () => {
    expect(themeStyleVars({ preset: "green", font: "gothic" })).toBeNull();
  });
});

describe("自由セクション", () => {
  it("upsert_section で新しい枠（料金表）を作り、お問い合わせの直前に置く", () => {
    const { data, appliedCount } = applyOps(base(), [
      {
        op: "upsert_section",
        key: "price",
        heading: "ご利用料金",
        rows: [{ label: "利用料", value: "原則無料" }],
      },
    ]);
    expect(appliedCount).toBe(1);
    expect(data.customSections[0].rows[0].value).toBe("原則無料");
    const order = data.layout.sectionOrder;
    expect(order.indexOf("custom:price")).toBe(order.indexOf("contact") - 1);
  });

  it("同じ key は更新になり、与えたパーツだけ置き換わる", () => {
    const first = applyOps(base(), [
      { op: "upsert_section", key: "faq", heading: "よくある質問", faqs: [{ q: "見学は？", a: "可" }] },
    ]).data;
    const { data } = applyOps(first, [
      { op: "upsert_section", key: "faq", body: ["お気軽にどうぞ"] },
    ]);
    expect(data.customSections).toHaveLength(1);
    expect(data.customSections[0].faqs).toHaveLength(1);
    expect(data.customSections[0].body).toEqual(["お気軽にどうぞ"]);
  });

  it("新規作成に見出しが無ければ理由付きで不採用", () => {
    const { appliedCount, rejected } = applyOps(base(), [{ op: "upsert_section", key: "x" }]);
    expect(appliedCount).toBe(0);
    expect(rejected[0].reason).toContain("見出し");
  });

  it("after で配置を指定できる", () => {
    const { data } = applyOps(base(), [
      { op: "upsert_section", key: "movie", heading: "紹介動画", after: "about" },
    ]);
    const order = data.layout.sectionOrder;
    expect(order.indexOf("custom:movie")).toBe(order.indexOf("about") + 1);
  });

  it("javascript: のボタンリンクは拒否する", () => {
    const { appliedCount } = applyOps(base(), [
      {
        op: "upsert_section",
        key: "sns",
        heading: "SNS",
        buttons: [{ label: "見る", url: "javascript:alert(1)" }],
      },
    ]);
    expect(appliedCount).toBe(0);
  });

  it("https / tel / mailto のボタンは通る", () => {
    const { appliedCount } = applyOps(base(), [
      {
        op: "upsert_section",
        key: "links",
        heading: "リンク",
        buttons: [
          { label: "Instagram", url: "https://instagram.com/test" },
          { label: "電話", url: "tel:0742-00-0000" },
          { label: "メール", url: "mailto:info@example.com" },
        ],
      },
    ]);
    expect(appliedCount).toBe(1);
  });

  it("remove_section で削除すると layout からも消える", () => {
    const made = applyOps(base(), [{ op: "upsert_section", key: "news", heading: "お知らせ" }]).data;
    const { data } = applyOps(made, [{ op: "remove_section", key: "news" }]);
    expect(data.customSections).toHaveLength(0);
    expect(data.layout.sectionOrder).not.toContain("custom:news");
  });

  it("自由セクションも表示切替・並び替えができる", () => {
    const made = applyOps(base(), [{ op: "upsert_section", key: "news", heading: "お知らせ" }]).data;
    const hidden = applyOps(made, [
      { op: "set_section_visibility", section: "custom:news", visible: false },
    ]).data;
    expect(orderedSections(hidden)).not.toContain("custom:news");
    const moved = applyOps(made, [{ op: "reorder_sections", order: ["hero", "custom:news"] }]).data;
    expect(orderedSections(moved).slice(0, 2)).toEqual(["hero", "custom:news"]);
  });

  it("layout に未登録の自由セクションもお問い合わせ直前に描画される", () => {
    const d = siteDataSchema.parse({
      ...base(),
      customSections: [{ key: "orphan", heading: "未登録" }],
    });
    const order = orderedSections(d);
    expect(order.indexOf("custom:orphan")).toBe(order.indexOf("contact") - 1);
  });

  it("generate_image 由来の写真を自由セクションへ追加できる", () => {
    const made = applyOps(base(), [{ op: "upsert_section", key: "works", heading: "作品紹介" }]).data;
    const { data } = applyOps(made, [
      { op: "add_photo", section: "works", photo: { url: "/api/media/abc", alt: "作品", caption: "" } },
    ]);
    expect(data.customSections[0].photos).toHaveLength(1);
    expect(data.gallery.photos).toHaveLength(0);
  });
});

describe("動画", () => {
  it.each([
    ["https://www.youtube.com/watch?v=abcDEF12345", "youtube", "abcDEF12345"],
    ["https://youtu.be/abcDEF12345?si=xyz", "youtube", "abcDEF12345"],
    ["https://www.youtube.com/shorts/abcDEF12345", "youtube", "abcDEF12345"],
    ["https://vimeo.com/123456789", "vimeo", "123456789"],
  ])("%s を埋め込み用に解釈できる", (url, provider, id) => {
    const v = parseVideoUrl(url);
    expect(v).toMatchObject({ provider, id });
  });

  it("対応外のサイトや不正なURLは null", () => {
    expect(parseVideoUrl("https://evil.example.com/watch?v=abcDEF12345")).toBeNull();
    expect(parseVideoUrl("javascript:alert(1)")).toBeNull();
    expect(parseVideoUrl("https://www.youtube.com/embed/videoseries?list=PL123")).toBeNull();
  });

  it("埋め込み先は固定ホストから組み立てる", () => {
    expect(videoEmbedSrc({ provider: "youtube", id: "abcDEF12345", title: "" })).toBe(
      "https://www.youtube-nocookie.com/embed/abcDEF12345",
    );
  });

  it("add_video でヒーローや自由セクションに動画を載せられる", () => {
    const made = applyOps(base(), [{ op: "upsert_section", key: "movie", heading: "紹介動画" }]).data;
    const { data, appliedCount } = applyOps(made, [
      { op: "add_video", target: "hero", url: "https://youtu.be/abcDEF12345" },
      { op: "add_video", target: "section", section: "movie", url: "https://vimeo.com/123456789" },
    ]);
    expect(appliedCount).toBe(2);
    expect(data.hero.video).toMatchObject({ provider: "youtube" });
    expect(data.customSections[0].videos[0]).toMatchObject({ provider: "vimeo" });
  });

  it("LINEで受け取った動画（Blob URL）はファイル動画として載る", () => {
    const made = applyOps(base(), [{ op: "upsert_section", key: "movie", heading: "紹介動画" }]).data;
    const { data } = applyOps(made, [
      {
        op: "add_video",
        target: "section",
        section: "movie",
        url: "https://abc123.public.blob.vercel-storage.com/uploads/video-1.mp4",
      },
    ]);
    expect(data.customSections[0].videos[0].provider).toBe("file");
  });

  it("埋め込めないURLは理由付きで不採用（黙って捨てない）", () => {
    const { appliedCount, rejected } = applyOps(base(), [
      { op: "add_video", target: "hero", url: "https://example.com/movie.mp4" },
    ]);
    expect(appliedCount).toBe(0);
    expect(rejected[0].reason).toContain("動画");
  });

  it("remove_videos でヒーロー動画を外せる", () => {
    const withVideo = applyOps(base(), [
      { op: "add_video", target: "hero", url: "https://youtu.be/abcDEF12345" },
    ]).data;
    const { data } = applyOps(withVideo, [{ op: "remove_videos", target: "hero" }]);
    expect(data.hero.video).toBeNull();
  });
});

describe("追加の掲載項目・ヒーロー文言", () => {
  it("set_detail_extra で定員などを追加・同じ項目は上書き", () => {
    const first = applyOps(base(), [{ op: "set_detail_extra", label: "定員", value: "20名" }]).data;
    const { data } = applyOps(first, [{ op: "set_detail_extra", label: "定員", value: "25名" }]);
    expect(data.details.extra).toEqual([{ label: "定員", value: "25名" }]);
  });

  it("remove_detail_extra で削除できる", () => {
    const first = applyOps(base(), [{ op: "set_detail_extra", label: "定員", value: "20名" }]).data;
    const { data } = applyOps(first, [{ op: "remove_detail_extra", label: "定員" }]);
    expect(data.details.extra).toEqual([]);
  });

  it("set_hero でボタン文言と肩書きを変えられる", () => {
    const { data } = applyOps(base(), [
      { op: "set_hero", ctaLabel: "見学予約はこちら", tagline: "多機能型事業所" },
    ]);
    expect(data.hero.ctaLabel).toBe("見学予約はこちら");
    expect(data.hero.tagline).toBe("多機能型事業所");
  });
});

describe("担当者への引き継ぎ（できませんで終わらせない）", () => {
  it("AIの handoff・不採用・画像失敗をまとめる", () => {
    const text = collectHandoff({
      modelHandoff: "ネット予約フォームの設置",
      rejectedReasons: ["この動画URLは埋め込めませんでした"],
      imageFailures: ["ひまわりのイラスト"],
    });
    expect(text).toContain("ネット予約フォーム");
    expect(text).toContain("自動反映できず");
    expect(text).toContain("画像生成に失敗");
  });

  it("引き継ぐものが無ければ null", () => {
    expect(collectHandoff({ rejectedReasons: [], imageFailures: [] })).toBeNull();
  });

  it("事業所向けの文面に「できません」を含めず、担当者対応を伝える", () => {
    const msg = withHandoffNotice("見学予約の案内を追加しました。", true);
    expect(msg).toContain("担当者");
    expect(msg).not.toContain("できません");
  });

  it("提案JSONの handoff を受け取れる", () => {
    const p = parseProposal('{"message":"案内を追加しました","ops":[],"handoff":"予約フォーム"}');
    expect(p.handoff).toBe("予約フォーム");
  });

  it("プロンプトが「できません」禁止と自由セクション・任意色を案内している", () => {
    const prompt = buildSystemPrompt();
    expect(prompt).toContain("「できません」で終わらせない");
    expect(prompt).toContain("upsert_section");
    expect(prompt).toContain("#RRGGBB");
    expect(prompt).toContain("add_video");
  });
});
