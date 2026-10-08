// 「お支払い・解約の管理」画面（Stripe カスタマーポータル）を開く。
//   /api/billing/manage?token=<manage token>
// 署名トークンで事業所を特定し、その事業所の Stripe 顧客で管理画面を作ってリダイレクトする。
// 失敗時は案内ページ（/billing/manage/<token>）へ戻し、事業所に生のエラーを見せない。

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db.js";
import { verifyToken } from "@/lib/tokens.js";
import { getPaymentProvider } from "@/server/billing/provider.js";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const base = process.env.APP_BASE_URL ?? url.origin;
  const landing = `${base}/billing/manage/${encodeURIComponent(token)}`;

  const auth = verifyToken(token, "manage");
  if (!auth.ok) return NextResponse.redirect(landing, { status: 303 });

  const sub = await prisma.subscription.findUnique({
    where: { facilityId: auth.facilityId },
    select: { stripeCustomerId: true },
  });
  if (!sub?.stripeCustomerId) return NextResponse.redirect(`${landing}?e=nocontract`, { status: 303 });

  try {
    const session = await getPaymentProvider().createManageSession({
      customerId: sub.stripeCustomerId,
      returnUrl: landing,
    });
    return NextResponse.redirect(session.url, { status: 303 });
  } catch (e) {
    console.error("[billing/manage] 管理画面の作成に失敗", auth.facilityId, e);
    return NextResponse.redirect(`${landing}?e=failed`, { status: 303 });
  }
}
