export type NoticeScope = "main" | "folder";
export type NoticeScrollMode = "once" | "continuous";
export type NoticeTextTone = "blue" | "black";

export type ScrollingNoticeItem = {
  id: string;
  messageMl: string;
  scope: NoticeScope;
  sectionSlug: string;
  subFolderSlug: string;
  scrollMode: NoticeScrollMode;
  expiresAt: string;
  active: boolean;
  textTone: NoticeTextTone;
  updatedAt: string;
};

export function parseNoticesFromNotes(notes?: string | null): ScrollingNoticeItem[] {
  if (!notes) return [];
  const match = notes.match(/\[SCROLL_NOTICES:([\s\S]*?)\]/i);
  if (!match?.[1]) return [];
  try {
    const parsed = JSON.parse(match[1]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx): ScrollingNoticeItem | null => {
        if (!item || typeof item !== "object") return null;
        const raw = item as Record<string, unknown>;
        const messageMl = String(raw.messageMl ?? "").trim();
        if (!messageMl) return null;
        const scope: NoticeScope = raw.scope === "folder" ? "folder" : "main";
        const scrollMode: NoticeScrollMode = raw.scrollMode === "once" ? "once" : "continuous";
        const textTone: NoticeTextTone = raw.textTone === "black" ? "black" : "blue";
        const fallbackId = "notice-" + String(idx + 1);
        return {
          id: String(raw.id ?? fallbackId),
          messageMl,
          scope,
          sectionSlug: String(raw.sectionSlug ?? "").trim(),
          subFolderSlug: String(raw.subFolderSlug ?? "").trim(),
          scrollMode,
          expiresAt: String(raw.expiresAt ?? ""),
          active: raw.active !== false,
          textTone,
          updatedAt: String(raw.updatedAt ?? ""),
        };
      })
      .filter((x): x is ScrollingNoticeItem => x !== null);
  } catch {
    return [];
  }
}

export function embedNoticesInNotes(existingNotes: string | null | undefined, notices: ScrollingNoticeItem[]): string {
  const cleaned = (existingNotes ?? "").replace(/\[SCROLL_NOTICES:[\s\S]*?\]/gi, "").trim();
  const payload = "[SCROLL_NOTICES:" + JSON.stringify(notices) + "]";
  return cleaned ? cleaned + "\n" + payload : payload;
}

export function isNoticeActiveNow(n: ScrollingNoticeItem, nowMs = Date.now()): boolean {
  if (!n.active || !n.messageMl.trim()) return false;
  if (n.expiresAt && n.expiresAt.trim()) {
    const expMs = Date.parse(n.expiresAt);
    if (!Number.isNaN(expMs) && nowMs > expMs) {
      return false;
    }
  }
  return true;
}

export function filterNoticesForContext(
  notices: ScrollingNoticeItem[],
  ctx: {
    page: "main" | "folder";
    sectionSlug?: string;
    subFolderSlug?: string;
  },
  nowMs = Date.now(),
): ScrollingNoticeItem[] {
  return notices.filter((n) => {
    if (!isNoticeActiveNow(n, nowMs)) return false;
    if (ctx.page === "main") {
      return n.scope === "main";
    }
    if (n.scope !== "folder") return false;
    const targetSec = (n.sectionSlug || "").trim().toLowerCase();
    const currentSec = (ctx.sectionSlug || "").trim().toLowerCase();
    if (!targetSec || targetSec !== currentSec) return false;
    const targetSub = (n.subFolderSlug || "").trim().toLowerCase();
    if (targetSub && targetSub !== "all") {
      const currentSub = (ctx.subFolderSlug || "").trim().toLowerCase();
      if (currentSub && currentSub !== "all" && targetSub !== currentSub) {
        return false;
      }
    }
    return true;
  });
}
