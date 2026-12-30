// 全国一斉の案内メール（方式B）配信CLI。
//   テスト（自分宛てに1通・DB記録なし）:
//     npm run broadcast-send -- --limit 1 --test-to you@example.com
//   本番（例: 奈良県へ30通・1.5秒間隔）:
//     npm run broadcast-send -- --name "B-奈良-1日目" --prefecture 奈良県 --limit 30
//   本番は --yes が無いと送信予定の件数を表示して止まる（誤送信防止）。
//   --check : DBにつないで未送信の宛先数だけ表示する（送信しない）。
//   --quiet : 事業所名を出さず件数だけ表示する（GitHub Actions など他人に見えうるログ向け）。

import { prisma } from "@/lib/db.js";
import { getMailProvider } from "@/server/mail/provider.js";
import { runBroadcast, countRemainingRecipients } from "@/server/mail/runBroadcast.js";

const DEFAULT_DELAY_MS = 1500;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  if (flag("check")) {
    const pref = arg("prefecture");
    const remaining = await countRemainingRecipients(pref);
    console.log(`接続OK。未送信の宛先: ${remaining} 件（${pref ?? "全国"}）`);
    return;
  }

  const quiet = flag("quiet");
  const limit = Number(arg("limit") ?? "0");
  const testTo = arg("test-to");
  const prefecture = arg("prefecture");
  const name = arg("name") ?? `broadcast-${new Date().toISOString().slice(0, 10)}${prefecture ? `-${prefecture}` : ""}`;
  const delayMs = Number(arg("delay-ms") ?? DEFAULT_DELAY_MS);
  if (!limit || limit < 1 || !Number.isFinite(delayMs) || delayMs < 0) {
    console.error("使い方: --limit <件数> [--prefecture <県>] [--name <名前>] [--delay-ms <ms>] [--test-to <宛先>] [--yes]");
    process.exit(1);
  }

  const provider = getMailProvider();
  if (!testTo && provider.name !== "resend") {
    console.error("本番送信には MAIL_PROVIDER=resend と MAIL_API_KEY / MAIL_FROM が必要です。");
    process.exit(1);
  }

  const sender = {
    orgName: process.env.MAIL_SENDER_ORG ?? "",
    address: process.env.MAIL_SENDER_ADDRESS,
    contact: process.env.MAIL_SENDER_CONTACT,
  };
  const replyTo = process.env.MAIL_BROADCAST_REPLY_TO || process.env.MAIL_SENDER_CONTACT || "";
  if (!replyTo.includes("@")) {
    console.error("返信先アドレス(MAIL_BROADCAST_REPLY_TO か MAIL_SENDER_CONTACT)が必要です。");
    process.exit(1);
  }

  if (!testTo && !flag("yes")) {
    const minutes = Math.ceil((limit * delayMs) / 60000);
    console.log(`本番送信の確認: ${prefecture ?? "全国"} へ最大 ${limit} 通（約${minutes}分）。`);
    console.log("よければ同じコマンドに --yes を付けて実行してください。");
    return;
  }

  const report = await runBroadcast({
    provider,
    name,
    prefecture,
    limit,
    delayMs,
    testTo,
    sender,
    replyTo,
    // quiet では事業所名を出さない。打ち切りの知らせだけは残す。
    onProgress: quiet ? (l) => { if (l.startsWith("連続")) console.log(l); } : (l) => console.log(l),
  });

  console.log("─".repeat(40));
  console.log(`${testTo ? `テスト送信 → ${testTo}` : `キャンペーン: ${name}`}`);
  if (report.campaignId) console.log(`campaignId: ${report.campaignId}`);
  console.log(`予定 ${report.planned} / 送信 ${report.sent} / 失敗 ${report.failed}${report.aborted ? "（打ち切り）" : ""}`);
  if (!testTo) console.log(`未送信の残り: ${await countRemainingRecipients(prefecture)} 件`);
  if (report.aborted) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error("配信失敗:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
