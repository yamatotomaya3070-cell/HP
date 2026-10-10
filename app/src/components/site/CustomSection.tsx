// 自由セクションと動画の表示（共通テンプレの一部・不可侵）。
// 中身はすべて構造化データ（customSections）由来。テキストはReactがエスケープし、
// リンクは保存時に https/tel/mailto のみへ検証済み、動画は固定ホストのプレーヤーのみ。

import type { ReactElement } from "react";
import type { CustomSection, Video } from "@/lib/siteData.js";
import { videoEmbedSrc } from "@/lib/videoEmbed.js";
import { Icon } from "./Icon.js";

/** 外部リンクは新しいタブ、tel/mailto/ページ内リンクはそのまま。 */
function linkProps(url: string): { target?: string; rel?: string } {
  return /^https?:\/\//.test(url) ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

export function VideoPlayer({ video }: { video: Video }): ReactElement {
  const src = videoEmbedSrc(video);
  return (
    <figure className="video-frame">
      {src ? (
        <iframe
          src={src}
          title={video.title || "動画"}
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : video.provider === "file" ? (
        <video src={video.url} controls preload="metadata" playsInline />
      ) : null}
      {video.title ? <figcaption>{video.title}</figcaption> : null}
    </figure>
  );
}

function Cards({ section }: { section: CustomSection }): ReactElement | null {
  if (section.items.length === 0) return null;
  return (
    <div className="card-grid">
      {section.items.map((item, i) => (
        <article className="feature-card" key={`${section.key}-item-${i}`}>
          {item.image ? (
            <div className="feature-media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image} alt="" loading="lazy" />
            </div>
          ) : null}
          <div className="feature-body">
            <div className="feature-head">
              {item.icon ? (
                <span className="feature-icon" aria-hidden="true">
                  <Icon name={item.icon} size={22} />
                </span>
              ) : null}
              <h3>{item.title}</h3>
            </div>
            {item.description ? <p>{item.description}</p> : null}
          </div>
        </article>
      ))}
    </div>
  );
}

function Rows({ section }: { section: CustomSection }): ReactElement | null {
  if (section.rows.length === 0) return null;
  return (
    <div className="detail-card">
      <dl className="detail-list">
        {section.rows.map((row, i) => (
          <div key={`${section.key}-row-${i}`}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Faqs({ section }: { section: CustomSection }): ReactElement | null {
  if (section.faqs.length === 0) return null;
  return (
    <div className="faq-list">
      {section.faqs.map((faq, i) => (
        <details className="faq-item" key={`${section.key}-faq-${i}`}>
          <summary>
            <span className="faq-q" aria-hidden="true">Q</span>
            {faq.q}
          </summary>
          <p>{faq.a}</p>
        </details>
      ))}
    </div>
  );
}

function NewsList({ section }: { section: CustomSection }): ReactElement | null {
  if (section.news.length === 0) return null;
  return (
    <ul className="news-list">
      {section.news.map((n, i) => (
        <li key={`${section.key}-news-${i}`}>
          {n.date ? <time>{n.date}</time> : null}
          <div>
            <h3>{n.title}</h3>
            {n.body ? <p>{n.body}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Photos({ section }: { section: CustomSection }): ReactElement | null {
  if (section.photos.length === 0) return null;
  return (
    <div className="gallery-grid">
      {section.photos.map((photo, i) => (
        <figure key={`${section.key}-photo-${i}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt={photo.alt} loading="lazy" />
          {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
        </figure>
      ))}
    </div>
  );
}

function Buttons({ section }: { section: CustomSection }): ReactElement | null {
  if (section.buttons.length === 0) return null;
  return (
    <div className="custom-buttons">
      {section.buttons.map((b, i) => (
        <a
          className={`btn${i === 0 ? " primary" : ""}`}
          href={b.url}
          key={`${section.key}-btn-${i}`}
          {...linkProps(b.url)}
        >
          {b.label}
          <Icon name="arrow" size={18} />
        </a>
      ))}
    </div>
  );
}

export function CustomSectionView({ section }: { section: CustomSection }): ReactElement {
  const id = `custom-${section.key}`;
  return (
    <section
      className={`section custom-section${section.style === "tinted" ? " tinted" : ""}`}
      id={id}
      aria-labelledby={`${id}-h`}
    >
      <div className="wrap custom-stack">
        {section.eyebrow ? <p className="eyebrow">{section.eyebrow}</p> : null}
        <h2 className="section-title" id={`${id}-h`}>
          {section.heading}
        </h2>
        {section.body.length > 0 ? (
          <div className="about-body">
            {section.body.map((p, i) => (
              <p key={`${section.key}-p-${i}`}>{p}</p>
            ))}
          </div>
        ) : null}
        <Cards section={section} />
        <Rows section={section} />
        <Faqs section={section} />
        <NewsList section={section} />
        {section.videos.length > 0 ? (
          <div className="video-grid">
            {section.videos.map((v, i) => (
              <VideoPlayer video={v} key={`${section.key}-video-${i}`} />
            ))}
          </div>
        ) : null}
        <Photos section={section} />
        <Buttons section={section} />
      </div>
    </section>
  );
}
