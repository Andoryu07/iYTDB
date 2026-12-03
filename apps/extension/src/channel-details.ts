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
