/**
 * Conversion panel — a slide-over that shows available conversions for a
 * selected snip and lets the user run one, preview the output, and copy it.
 *
 * Uses @snipwise/converters' `conversionsForType` to build the menu, then
 * dispatches via the converter's `run` function. For image conversions, it
 * routes through the Tauri bridge to export the image asset to a chosen
 * format on disk.
 */
import { useState } from "react";
import { X, Copy, Check, Download } from "lucide-react";
import type { Snip } from "@snipwise/shared-types";
import {
  conversionsForType,
  findConversion,
  type ConversionDef,
} from "@snipwise/converters";
import { exportImage } from "@snipwise/converters";
import { copyText, saveImageFromDataUrl, readAssetDataUrl, listAssetsForSnip } from "@/bridge";
import { TypeBadge } from "@/components/TypeBadge";
import { Button, IconButton } from "@/components/Button";

interface ConversionPanelProps {
  snip: Snip;
  onClose: () => void;
}

export function ConversionPanel({ snip, onClose }: ConversionPanelProps) {
  // All applicable conversions for this snip type.
  const conversions = conversionsForType(snip.type);

  // Group by category for the UI.
  const grouped = groupByCategory(conversions);

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-[380px] flex-col border-l border-hairline bg-canvas shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
        <div className="flex items-center gap-2.5">
          <TypeBadge type={snip.type} />
          <h3 className="text-[15px] font-semibold text-ink">Convert</h3>
        </div>
        <IconButton label="Close" onClick={onClose}>
          <X className="h-4 w-4" />
        </IconButton>
      </div>

      {/* Conversion list */}
      <div className="flex-1 overflow-y-auto p-5">
        {Object.entries(grouped).map(([category, defs]) => (
          <div key={category} className="mb-6">
            <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted-soft">
              {category}
            </h4>
            <div className="space-y-1.5">
              {defs.map((def) => (
                <ConversionRow
                  key={def.id}
                  def={def}
                  snip={snip}
                  onClose={onClose}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A single conversion row: label + output preview + copy button. */
function ConversionRow({
  def,
  snip,
  onClose,
}: {
  def: ConversionDef;
  snip: Snip;
  onClose: () => void;
}) {
  const [output, setOutput] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    // Image conversions are special: they don't use the text `run` fn.
    if (def.id.startsWith("image.")) {
      await handleImageExport(def, snip, onClose);
      return;
    }
    setLoading(true);
    try {
      const result = def.run(snip.contentText ?? "");
      setOutput(result);
    } catch (e) {
      setOutput(`Error: ${e}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!output) return;
    void copyText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-lg border border-hairline bg-canvas p-3 transition-shadow hover:shadow-[0_1px_4px_rgba(20,20,19,0.04)]">
      <div className="flex items-center justify-between">
        <button
          onClick={handleClick}
          disabled={loading}
          className="text-[14px] font-medium text-ink transition-colors hover:text-primary disabled:opacity-50"
        >
          {def.label}
        </button>
        {output && (
          <IconButton label="Copy output" onClick={handleCopy}>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </IconButton>
        )}
      </div>

      {output && (
        <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-surface-dark-soft p-2.5 font-mono text-[13px] text-on-dark">
          {output.length > 2000 ? output.slice(0, 2000) + "…" : output}
        </pre>
      )}
    </div>
  );
}

/**
 * Image export: reads the snip's image asset via the Tauri bridge, converts
 * format via the canvas-based exporter, and triggers a save-to-disk command.
 */
async function handleImageExport(
  def: ConversionDef,
  snip: Snip,
  onClose: () => void,
) {
  // Map the conversion id to a format + extension.
  const formatMap: Record<string, "png" | "jpeg" | "webp"> = {
    "image.export-png": "png",
    "image.export-jpg": "jpeg",
    "image.export-webp": "webp",
  };
  const extMap: Record<string, string> = {
    "image.export-png": "png",
    "image.export-jpg": "jpg",
    "image.export-webp": "webp",
  };

  const format = formatMap[def.id];
  const ext = extMap[def.id];
  if (!format) return;

  // Load the snip's image asset.
  const assets = await listAssetsForSnip(snip.id);
  if (!assets[0]) return;
  const dataUrl = await readAssetDataUrl(assets[0].localPath);
  if (!dataUrl) return;

  // Re-encode via the canvas exporter (only available in the webview).
  const result = await exportImage(dataUrl, format);

  // Save to disk via the Rust command.
  await saveImageFromDataUrl(result.dataUrl, ext);
  onClose();
}

/** Group conversions by their category string for sectioned display. */
function groupByCategory(
  defs: ConversionDef[],
): Record<string, ConversionDef[]> {
  const out: Record<string, ConversionDef[]> = {};
  for (const d of defs) {
    if (!out[d.category]) out[d.category] = [];
    out[d.category].push(d);
  }
  return out;
}
