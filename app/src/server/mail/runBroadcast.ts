// 全国一斉の案内メール配信（方式B＝共通文面・事業所専用HPなし）。
// 原則: 個別送信のみ・配信停止/受信拒否は送らない・同じアドレスへは1通だけ・一度送ったアドレスには再送しない。
// 送信間隔(delayMs)と1回あたりの上限(limit)で量を絞り、連続失敗が続いたら打ち切る（送信枠切れ・停止の検知）。
// 送信済みの記録は LeadEvent(email_sent, meta.kind="broadcast")。Facility.status は変えない（方式Aと独立）。

import { prisma } from "@/lib/db.js";
import { type MailProvider } from "./provider.js";
import { buildUnsubscribeUrl } from "./unsubscribe.js";
import { composeBroadcastEmail, assertSenderComplete } from "./composeBroadcast.js";
import { type SalesSender } from "./composeSales.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string | null | undefined): string | null {
  const e = (raw ?? "").trim().toLowerCase();
  return EMAIL_PATTERN.test(e) ? e : null;
}

export interface BroadcastCandidate {
  id: string;
  name: string;
  email: string | null;
}

export interface PlannedRecipient {
  email: string;
  /** 本文の宛名・配信停止リンクに使う代表事業所。 */
  primary: BroadcastCandidate;
  /** 同じアドレスを持つ全事業所（送信済み記録を全員に付ける）。 */
  facilityIds: string[];
}

/**
 * 送信先を決める純関数。アドレスを正規化して重複をまとめ、
 * 配信停止済み・送信済みアドレスと不正アドレスを除き、先頭 limit 件を返す。
 */
export function planRecipients(
  candidates: readonly BroadcastCandidate[],
  excludedEmails: ReadonlySet<string>,
  limit: number,
): PlannedRecipient[] {
  const byEmail = new Map<string, PlannedRecipient>();
  for (const c of candidates) {
    const email = normalizeEmail(c.email);
    if (!email || excludedEmails.has(email)) continue;
    const existing = byEmail.get(email);
    byEmail.set(
      email,
      existing
        ? { ...existing, facilityIds: [...existing.facilityIds, c.id] }
        : { email, primary: c, facilityIds: [c.id] },
    );
  }
  return [...byEmail.values()].slice(0, Math.max(0, limit));
}

export interface RunBroadcastOptions {
  provider: MailProvider;
  name: string;
  prefecture?: string;
  limit: number;
  /** 1通ごとの待ち時間（ミリ秒）。Resend の秒間上限を超えないように。 */
  delayMs: number;
  /** 連続でこの回数失敗したら打ち切る。 */
  maxConsecutiveFailures?: number;
  /** テスト送信先。指定時はこの宛先にだけ送り、DBには何も記録しない。 */
  testTo?: string;
  sender: SalesSender;
  replyTo: string;
  baseUrl?: string;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (line: string) => void;
}

export interface RunBroadcastReport {
  campaignId?: string;
  planned: number;
  sent: number;
  failed: number;
  aborted: boolean;
  failures: { email: string; error: string }[];
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function loadExcludedEmails(): Promise<Set<string>> {
  const [suppressed, sentFacilities] = await Promise.all([
    prisma.suppressionList.findMany({ select: { email: true } }),
    prisma.facility.findMany({
      where: { email: { not: null }, leadEvents: { some: { type: "email_sent" } } },
      select: { email: true },
    }),
  ]);
  return new Set(
    [...suppressed, ...sentFacilities]
      .map((r) => normalizeEmail(r.email))
      .filter((e): e is string => e !== null),
  );
}

async function loadCandidates(prefecture?: string): Promise<BroadcastCandidate[]> {
  return prisma.facility.findMany({
    where: {
      email: { not: null },
      status: { not: "suppressed" },
      leadEvents: { none: { type: "email_sent" } },
      ...(prefecture ? { prefecture } : {}),
    },
    select: { id: true, name: true, email: true },
    orderBy: [{ prefecture: "asc" }, { createdAt: "asc" }],
  });
}

async function recordSent(recipient: PlannedRecipient, campaignId: string, messageId: string) {
  await prisma.$transaction([
    prisma.leadEvent.createMany({
      data: recipient.facilityIds.map((facilityId) => ({
        facilityId,
        type: "email_sent" as const,
        meta: { kind: "broadcast", campaignId, messageId, email: recipient.email },
      })),
    }),
    prisma.emailCampaign.update({
      where: { id: campaignId },
      data: { sentCount: { increment: 1 } },
    }),
  ]);
}

/** まだ送っていない（送信可能な）宛先の数。送信もDB書き込みもしない。接続確認・残数確認用。 */
export async function countRemainingRecipients(prefecture?: string): Promise<number> {
  const [candidates, excluded] = await Promise.all([loadCandidates(prefecture), loadExcludedEmails()]);
  return planRecipients(candidates, excluded, Number.POSITIVE_INFINITY).length;
}

export async function runBroadcast(opts: RunBroadcastOptions): Promise<RunBroadcastReport> {
  assertSenderComplete(opts.sender);
  const baseUrl = opts.baseUrl ?? process.env.APP_BASE_URL ?? "http://localhost:3000";
  const sleep = opts.sleep ?? defaultSleep;
  const maxFails = opts.maxConsecutiveFailures ?? 3;
  const log = opts.onProgress ?? (() => {});
  const isTest = Boolean(opts.testTo);

  const [candidates, excluded] = await Promise.all([loadCandidates(opts.prefecture), loadExcludedEmails()]);
  const recipients = planRecipients(candidates, excluded, opts.limit);

  const campaign = isTest
    ? null
    : await prisma.emailCampaign.create({
        data: { name: opts.name, prefecture: opts.prefecture, isTest: false },
      });

  let sent = 0;
  let consecutiveFails = 0;
  const failures: RunBroadcastReport["failures"] = [];

  for (const [i, r] of recipients.entries()) {
    const unsubscribeUrl = buildUnsubscribeUrl(r.primary.id, baseUrl);
    const { subject, text } = composeBroadcastEmail({
      facilityName: r.primary.name,
      serviceUrl: `${baseUrl}/`,
      unsubscribeUrl,
      sender: opts.sender,
    });

    try {
      const { messageId } = await opts.provider.send({
        to: opts.testTo ?? r.email,
        replyTo: opts.replyTo,
        subject,
        text,
        headers: { "List-Unsubscribe": `<${unsubscribeUrl}>, <mailto:${opts.replyTo}?subject=unsubscribe>` },
      });
      sent += 1;
      consecutiveFails = 0;
      if (campaign) await recordSent(r, campaign.id, messageId);
      log(`[${i + 1}/${recipients.length}] 送信 ${r.primary.name}`);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      failures.push({ email: r.email, error });
      consecutiveFails += 1;
      log(`[${i + 1}/${recipients.length}] 失敗 ${r.primary.name}: ${error}`);
      if (consecutiveFails >= maxFails) {
        log(`連続${maxFails}回失敗したため打ち切りました（送信枠の上限・停止の可能性）。`);
        return { campaignId: campaign?.id, planned: recipients.length, sent, failed: failures.length, aborted: true, failures };
      }
    }

    if (i < recipients.length - 1) await sleep(opts.delayMs);
  }

  return { campaignId: campaign?.id, planned: recipients.length, sent, failed: failures.length, aborted: false, failures };
}
