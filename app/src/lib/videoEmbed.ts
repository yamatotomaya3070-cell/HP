// 動画URL → 検証済みの埋め込み情報への変換（純関数・client安全）。
// 事業所が貼ったURLをそのまま iframe に入れると任意サイトを埋め込めてしまうため、
// YouTube / Vimeo の動画IDだけを取り出して保存し、src はテンプレ側で固定ホストから組み立てる。

import type { Video } from "./siteData.js";

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;
const VIMEO_ID = /^[0-9]{4,15}$/;

function parseUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function youtubeId(url: URL): string | null {
  if (url.hostname === "youtu.be") return url.pathname.slice(1).split("/")[0] || null;
  const v = url.searchParams.get("v");
  if (v) return v;
  // /embed/<id> /shorts/<id> /live/<id>
  const m = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
  return m ? m[1] : null;
}

function vimeoId(url: URL): string | null {
  const m = url.pathname.match(/\/(?:video\/)?([0-9]{4,15})(?:\/|$)/);
  return m ? m[1] : null;
}

/** YouTube / Vimeo のURLから動画を取り出す。対応外・不正なら null。 */
export function parseVideoUrl(raw: string, title = ""): Video | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (YOUTUBE_HOSTS.has(host)) {
    const id = youtubeId(url);
    // /embed/videoseries は再生リストで単体動画ではない。
    return id && id !== "videoseries" && YOUTUBE_ID.test(id) ? { provider: "youtube", id, title } : null;
  }
  if (VIMEO_HOSTS.has(host)) {
    const id = vimeoId(url);
    return id && VIMEO_ID.test(id) ? { provider: "vimeo", id, title } : null;
  }
  return null;
}

/** 埋め込みプレーヤーのURL。file は <video> で直接再生するため null。 */
export function videoEmbedSrc(video: Video): string | null {
  switch (video.provider) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${video.id}`;
    case "vimeo":
      return `https://player.vimeo.com/video/${video.id}`;
    case "file":
      return null;
  }
}
