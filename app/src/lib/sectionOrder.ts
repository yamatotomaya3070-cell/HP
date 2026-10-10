// テンプレの描画順（純関数・client安全）。保存済みの layout を尊重しつつ、
// 新しく増えた正規セクションや layout 未登録の自由セクションを本来の位置へ補完する。

import { SECTIONS, type Section, type SectionRef, type SiteData, customRef } from "./siteData.js";

/** 保存済みの section 順を尊重しつつ、未登録の正規セクションを本来の位置へ補完する。
 *  既存データ（新セクション未登録）でも一日の流れ/アクセスが描画されるようにする。
 *  自由セクションは layout に未登録ならお問い合わせの直前へ、削除済みの参照は捨てる。 */
export function orderedSections(data: SiteData): SectionRef[] {
  const hidden = new Set<SectionRef>(data.layout.hidden);
  const customRefs = data.customSections.map((c) => customRef(c.key));
  const known = new Set<SectionRef>([...SECTIONS, ...customRefs]);
  // 保存順（重複・削除済み参照を除去）。
  const saved = data.layout.sectionOrder.filter(
    (s, i, arr) => arr.indexOf(s) === i && known.has(s),
  );
  const savedCanonical = saved.filter((s): s is Section => !s.startsWith("custom:"));
  const savedSet = new Set<SectionRef>(saved);

  // 1) 正規セクションの並びを作る（従来ロジック）。
  const canonical: Section[] = [];
  let si = 0;
  for (const c of SECTIONS) {
    while (si < savedCanonical.length && savedCanonical[si] === c) {
      canonical.push(savedCanonical[si]);
      si += 1;
    }
    if (!savedSet.has(c)) canonical.push(c);
  }
  for (; si < savedCanonical.length; si += 1) {
    if (!canonical.includes(savedCanonical[si])) canonical.push(savedCanonical[si]);
  }

  // 2) 保存順にある自由セクションを、直前の保存要素の後ろへ差し込む。
  let result: SectionRef[] = [...canonical];
  saved.forEach((ref, i) => {
    if (!ref.startsWith("custom:")) return;
    const prev = saved.slice(0, i).reverse().find((r) => result.includes(r));
    const at = prev ? result.indexOf(prev) + 1 : 0;
    result = [...result.slice(0, at), ref, ...result.slice(at)];
  });

  // 3) 未登録の自由セクションはお問い合わせの直前へ。
  for (const ref of customRefs) {
    if (result.includes(ref)) continue;
    const at = result.indexOf("contact");
    result = at >= 0 ? [...result.slice(0, at), ref, ...result.slice(at)] : [...result, ref];
  }
  return result.filter((s) => !hidden.has(s));
}

