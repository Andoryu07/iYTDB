import { channelUrl, mergeChannelInto, type Store } from "@iytdb/core";

export interface ChannelPageDetails {
  channelId?: string;
  avatarUrl?: string;
  name?: string;
}

const attr = (html: string, re: RegExp) => re.exec(html)?.[1]?.replace(/&amp;/g, "&");

/** Pulls the channel id, name and profile picture out of a channel page's HTML. */
export function parseChannelPage(html: string): ChannelPageDetails {
  const details: ChannelPageDetails = {};
  const id =
    attr(html, /<meta itemprop="identifier" content="(UC[\w-]{10,})"/) ??
    attr(html, /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{10,})"/) ??
    attr(html, /"externalId":"(UC[\w-]{10,})"/);
  if (id) details.channelId = id;
  const image = attr(html, /<meta property="og:image" content="([^"]+)"/);
  if (image && /yt3\.(?:ggpht|googleusercontent)\.com/.test(image)) details.avatarUrl = image.replace(/=s\d+(-)/, "=s176$1");
  const name = attr(html, /<meta property="og:title" content="([^"]+)"/);
  if (name) details.name = name.replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  return details;
}

const RECHECK_MS = 7 * 86_400_000;
const PER_RUN = 40;
const DELAY_MS = 1500;

/**
 * Fills in missing profile pictures (and channel ids for creators only known
 * by @handle) by reading their channel pages, a few at a time.
 */
export class ChannelDetailsFiller {
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly store: Store,
    private readonly fetchHtml: (url: string) => Promise<string> = async (url) => {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    },
    private readonly delayMs = DELAY_MS,
  ) {}

  /** Starts a run unless one is in progress (then runs once more afterwards). */
  schedule(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.run().finally(() => {
      this.running = null;
      if (this.again) {
        this.again = false;
        void this.schedule();
      }
    });
    return this.running;
  }

  private async run(): Promise<void> {
    const now = Date.now();
    const channels = (await this.store.getAll("channels"))
      .filter((c) => c.id !== "unknown" && (!c.avatarUrl || c.id.startsWith("@")))
      .filter((c) => !c.detailsCheckedAt || now - c.detailsCheckedAt > RECHECK_MS)
      .slice(0, PER_RUN);

    for (const [i, channel] of channels.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, this.delayMs));
      let details: ChannelPageDetails = {};
      try {
        details = parseChannelPage(await this.fetchHtml(channelUrl(channel.id)));
      } catch (err) {
        console.warn("[iYTDB] could not read channel page", channel.id, err);
      }
      const targetId = details.channelId && channel.id.startsWith("@") ? details.channelId : channel.id;
      if (targetId !== channel.id) await mergeChannelInto(this.store, channel.id, targetId);
      const current = (await this.store.get("channels", targetId)) ?? { ...channel, id: targetId };
      await this.store.put("channels", {
        ...current,
        ...(channel.id.startsWith("@") && !current.handle ? { handle: channel.id } : {}),
        name: current.name && current.name !== current.id ? current.name : (details.name ?? current.name),
        ...(details.avatarUrl && !current.avatarUrl ? { avatarUrl: details.avatarUrl } : {}),
        firstSeenAt: Math.min(current.firstSeenAt, channel.firstSeenAt),
        detailsCheckedAt: Date.now(),
      });
    }
  }
}

export interface OEmbed {
  title?: string;
  author_name?: string;
  author_url?: string;
}

/** "https://www.youtube.com/@name" → "@name" */
export function handleFromAuthorUrl(url: string | undefined): string | undefined {
  const m = url?.match(/youtube\.com\/(@[^/?#]+)/);
  return m ? decodeURIComponent(m[1]!) : undefined;
}

const VIDEOS_PER_RUN = 150;

/**
 * Double-checks which channel uploaded each stored video using YouTube's
 * public oEmbed endpoint, and moves videos saved under the wrong creator.
 * Each video is checked once.
 */
export class VideoChannelChecker {
  private running: Promise<number> | null = null;

  constructor(
    private readonly store: Store,
    private readonly fetchOEmbed: (videoId: string) => Promise<OEmbed | null> = async (videoId) => {
      const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
      const res = await fetch(url, { credentials: "omit" });
      if (res.status === 401 || res.status === 403 || res.status === 404) return null; // private or deleted
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as OEmbed;
    },
    private readonly delayMs = 400,
  ) {}

  /** Checks up to a batch of unchecked videos; resolves with how many were moved. */
  run(): Promise<number> {
    this.running ??= this.check().finally(() => (this.running = null));
    return this.running;
  }

  private async check(): Promise<number> {
    const videos = (await this.store.getAll("videos")).filter((v) => !v.channelCheckedAt && !v.id.startsWith("demo")).slice(0, VIDEOS_PER_RUN);
    if (videos.length === 0) return 0;
    const channels = await this.store.getAll("channels");
    let moved = 0;
    for (const [i, video] of videos.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, this.delayMs));
      let embed: OEmbed | null;
      try {
        embed = await this.fetchOEmbed(video.id);
      } catch {
        continue; // try again on a later run
      }
      const current = channels.find((c) => c.id === video.channelId);
      const handle = handleFromAuthorUrl(embed?.author_url);
      const name = embed?.author_name;
      const matches =
        !embed ||
        (!handle && !name) ||
        (handle && (current?.handle?.toLowerCase() === handle.toLowerCase() || current?.id.toLowerCase() === handle.toLowerCase())) ||
        (!handle && name && current?.name === name);
      let channelId = video.channelId;
      // Learn the handle of a correctly matched creator that was stored without one.
      if (current && handle && !current.handle && !current.id.startsWith("@") && name && current.name === name) {
        current.handle = handle;
        await this.store.put("channels", { ...current });
      }
      if (!matches && !(handle && current?.handle?.toLowerCase() === handle.toLowerCase())) {
        const target =
          channels.find((c) => handle && (c.handle?.toLowerCase() === handle.toLowerCase() || c.id.toLowerCase() === handle.toLowerCase())) ??
          channels.find((c) => name && c.name === name);
        if (target) {
          channelId = target.id;
        } else {
          const now = Date.now();
          const created = { id: handle ?? `@${name}`, name: name ?? handle!, ...(handle ? { handle } : {}), firstSeenAt: video.firstSeenAt, updatedAt: now };
          channels.push(created);
          await this.store.put("channels", created);
          channelId = created.id;
        }
        const sessions = (await this.store.getAll("sessions")).filter((s) => s.videoId === video.id && s.channelId !== channelId);
        await this.store.putMany("sessions", sessions.map((s) => ({ ...s, channelId })));
        moved++;
      }
      await this.store.put("videos", { ...video, channelId, channelCheckedAt: Date.now() });
    }
    return moved;
  }
}
