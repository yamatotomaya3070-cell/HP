// 契約中の事業所へ送る「お支払い・解約の管理」リンクを発行する（解約・カード変更の問い合わせ対応用）。
//   npm run manage-link -- --facilityNumber 2910103973
// 発行したURL(/billing/manage/<token>) を開くと、Stripe の管理画面（解約・カード変更・請求履歴）へ進める。

import { prisma } from "@/lib/db.js";
import { manageLinkFor } from "@/server/billing/manageLink.js";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const facilityNumber = arg("facilityNumber");
  if (!facilityNumber) throw new Error("--facilityNumber が必要です");

  const facility = await prisma.facility.findUnique({
    where: { facilityNumber },
    select: { id: true, name: true, subscription: { select: { stripeCustomerId: true } } },
  });
  if (!facility) throw new Error(`事業所番号が見つかりません: ${facilityNumber}`);

  const base = process.env.APP_BASE_URL ?? "http://localhost:3000";
  console.log(`事業所: ${facility.name}`);
  if (!facility.subscription?.stripeCustomerId) {
    console.log("※ この事業所はまだカード登録がありません（リンクを開いても管理画面には進めません）");
  }
  console.log("お支払い・解約の管理リンク(1年間有効):");
  console.log(manageLinkFor(facility.id, base));
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
