/**
 * SnipCard — the unit of the clipboard list / dashboard grid.
 *
 * Renders a snip with:
 *  - a colored accent rail on the left (the type identity)
 *  - a TypeBadge + relative time + source app header
 *  - a content preview whose body varies by type (text/code/link/color/image)
 *  - a footer of inline actions: pin, copy, convert, open-in-dashboard, delete
 *
 * Two visual modes via the `dense` prop:
 *  - dense=true  -> compact row used in the popup window
 *  - dense=false -> full card used in the dashboard bento grid
 */
import { useEffect, useState } from "react";
import {
  Copy,
  Pin,
  PinOff,
  Trash2,
  Wand2,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";
import type { Snip, SnipAsset } from "@snipwise/shared-types";
import { TYPE_ACCENTS } from "@snipwise/shared-types";
import { IconButton } from "./Button";
import { TypeBadge } from "./TypeBadge";
import { copyText, listAssetsForSnip, readAssetDataUrl } from "@/bridge";
import { formatRelativeTime } from "@/lib/time";

interface SnipCardProps {
  snip: Snip;
  dense?: boolean;
  pinned?: boolean;
  onPin?: (snip: Snip) => void;
  onDelete?: (snip: Snip) => void;
  onConvert?: (snip: Snip) => void;
  onOpenInDashboard?: (snip: Snip) => void;
}

export function SnipCard({
  snip,
  dense = false,
  pinned,
  onPin,
  onDelete,
  onConvert,
  onOpenInDashboard,
}: SnipCardProps) {
  const accent = TYPE_ACCENTS[snip.type].color;

  return (
    <div
      // The accent rail is a thin left border in the snip's type color.
      style={{ borderLeftColor: accent }}
      className={`group relative overflow-hidden rounded-lg border border-l-[3px] border-hairline bg-canvas px-4 py-3 transition-shadow hover:shadow-[0_2px_8px_rgba(20,20,19,0.06)] ${
        dense ? "" : ""
      }`}
    >
      {/* Header: type badge + meta */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TypeBadge type={snip.type} withLabel={!dense} />
          {snip.isPinned && (
            <Pin className="h-3.5 w-3.5 text-primary" fill="currentColor" />
          )}
        </div>
        <span className="text-[12px] text-muted-soft">
          {formatRelativeTime(snip.createdAt)}
        </span>
      </div>

      {/* Content preview — varies by snip type */}
      <SnipBody snip={snip} dense={dense} />

      {/* Source app, if known */}
      {snip.sourceApp && (
        <div className="mt-2 text-[11px] text-muted-soft">from {snip.sourceApp}</div>
      )}

      {/* Footer actions */}
      <div className="mt-3 flex items-center justify-between gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <div className="flex items-center gap-1">
          <IconButton label="Copy" onClick={() => copyText(snip.contentText ?? "")}>
            <Copy className="h-4 w-4" />
          </IconButton>
          {onPin && (
            <IconButton
              label={snip.isPinned ? "Unpin" : "Pin"}
              onClick={() => onPin(snip)}
            >
              {snip.isPinned ? (
                <PinOff className="h-4 w-4" />
              ) : (
                <Pin className="h-4 w-4" />
              )}
            </IconButton>
          )}
          {onConvert && snip.type !== "image" && (
            <IconButton label="Convert" onClick={() => onConvert(snip)}>
              <Wand2 className="h-4 w-4" />
            </IconButton>
          )}
          {onOpenInDashboard && (
            <IconButton label="Open in dashboard" onClick={() => onOpenInDashboard(snip)}>
              <ExternalLink className="h-4 w-4" />
            </IconButton>
          )}
        </div>
        {onDelete && (
          <IconButton
            label="Delete"
            className="hover:!bg-error/10 hover:!text-error"
            onClick={() => onDelete(snip)}
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        )}
      </div>

      {/* Suppress the unused warning while keeping the API forward-compatible. */}
      {pinned !== undefined ? null : null}
    </div>
  );
}

/**
 * The body of the card, switched by snip type.
 * Each branch knows how to preview its kind well.
 */
function SnipBody({ snip, dense }: { snip: Snip; dense: boolean }) {
  switch (snip.type) {
    case "color":
      return <ColorBody snip={snip} />;
    case "image":
      return <ImageBody snip={snip} dense={dense} />;
    case "code":
      return (
        <pre
          className={`overflow-x-auto rounded-md bg-surface-dark-soft p-3 font-mono text-[13px] text-on-dark ${
            dense ? "line-clamp-3" : "line-clamp-6"
          }`}
        >
          <code>{snip.contentText}</code>
        </pre>
      );
    case "link":
      return (
        <a
          href={snip.contentText ?? "#"}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="block break-all font-medium text-type-link underline-offset-2 hover:underline"
        >
          {snip.contentText}
        </a>
      );
    case "text":
    default:
      return (
        <p
          className={`whitespace-pre-wrap break-words text-[15px] leading-relaxed text-body ${
            dense ? "line-clamp-3" : "line-clamp-6"
          }`}
        >
          {snip.contentText}
        </p>
      );
  }
}

/** Color swatch preview for color snips. */
function ColorBody({ snip }: { snip: Snip }) {
  const value = snip.contentText?.trim() ?? "";
  return (
    <div className="flex items-center gap-3">
      <div
        className="h-9 w-9 shrink-0 rounded-md border border-hairline"
        style={{ backgroundColor: value }}
        aria-hidden
      />
      <code className="font-mono text-[14px] text-ink">{value}</code>
    </div>
  );
}

/** Async image body: loads the asset data URL on mount. */
function ImageBody({ snip, dense }: { snip: Snip; dense: boolean }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const assets = await listAssetsForSnip(snip.id);
      const first: SnipAsset | undefined = assets[0];
      if (!first) return;
      const u = await readAssetDataUrl(first.localPath);
      if (alive) setUrl(u);
    })();
    return () => {
      alive = false;
    };
  }, [snip.id]);

  if (!url) {
    return (
      <div className="flex h-20 items-center justify-center text-muted-soft">
        <ImageIcon className="h-6 w-6" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={snip.preview ?? "snip image"}
      className={`w-full rounded-md object-cover ${dense ? "max-h-40" : "max-h-64"}`}
      loading="lazy"
    />
  );
}
