/**
 * Popup window root.
 *
 * This is the Win+V-style quick-access panel: a small floating, undecorated
 * window with a search bar, type filters, and a compact scrollable list of
 * recent clips. Keyboard-first; opens/closes via the global hotkey.
 */
import { useEffect, useState, useCallback, useRef } from "react";
import { Search, X, ArrowDownUp, FolderOpen, ClipboardCopy } from "lucide-react";
import { useClipboardStore } from "@/stores/clipboardStore";
import { useSettingsStore } from "@/stores/settings";
import { onSnipCaptured } from "@/bridge";
import ClipboardCard from "@/components/ClipboardCard";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SearchBar from "@/components/SearchBar";
import FilterTabs from "@/components/FilterTabs";
import FolderList from "@/components/FolderList";
import ConversionModal from "@/components/ConversionModal";
import Toast from "@/components/Toast";
import { BrandMark } from "@/components/BrandMark";
import { EmptyState } from "@/components/EmptyState";
import { formatBytes } from "@/lib/utils";
import { snipToClip } from "@/types";
import type { Clip } from "@/types";

export function PopupWindow() {
  const {
    items,
    isLoading,
    fetchItems,
    refreshStats,
    captureClipboard,
    toasts,
    selectedItem,
    showConversionModal,
    setShowConversionModal,
    addToast,
    fetchFolders,
    selectedFolderId,
    addItem,
  } = useClipboardStore();

  const [query, setQuery] = useState("");

  // Filter items by selected folder
  const filteredItems = items.filter((item) => {
    if (selectedFolderId === null) return true;
    return item.folderId === selectedFolderId;
  });

  // Capture clipboard content when popup opens (TEXT ONLY)
  // Images are handled exclusively by pollClipboard to avoid duplicates
  const captureCurrentClipboard = useCallback(async () => {
    try {
      // Only capture text on popup open - images handled by polling
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        await captureClipboard(text);
      }
    } catch {
      console.log("Could not read clipboard");
    }
  }, [captureClipboard]);

  // Track last captured content to avoid duplicates in polling
  const lastCapturedRef = useRef<string>("");

  // Load recent clips on mount + subscribe to live captures.
  useEffect(() => {
    // Fetch existing items and folders once on popup open
    fetchItems();
    fetchFolders();
    refreshStats();

    // Capture current clipboard content once on open
    captureCurrentClipboard();

    // Smart polling: check clipboard every 1 second for text AND images
    // Only adds new items locally - no full refetch to prevent blinking
    const lastImageHashRef = { current: "" };

    const pollClipboard = async () => {
      try {
        // Use navigator.clipboard.read() to check for both text and images
        const clipboardItems = await navigator.clipboard.read();

        for (const clipItem of clipboardItems) {
          // Check for images first (screenshots, copied images)
          const imageTypes = clipItem.types.filter((type) => type.startsWith("image/"));
          if (imageTypes.length > 0) {
            const imageType = imageTypes[0];
            const blob = await clipItem.getType(imageType);

            // Create a simple hash from blob size + timestamp to detect new images
            const imageHash = `img_${blob.size}_${blob.type}`;

            if (imageHash !== lastImageHashRef.current) {
              // Check if similar image already exists
              const alreadyExists = items.some(
                (item) => item.type === "image" && item.metadata?.imageHash === imageHash
              );

              if (!alreadyExists) {
                lastImageHashRef.current = imageHash;

                // Convert to data URL
                const reader = new FileReader();
                reader.onloadend = async () => {
                  const dataUrl = reader.result as string;

                  const response = await window.__TAURI__.invoke("capture_image", {
                    imageData: dataUrl,
                    mimeType: imageType,
                    imageHash: imageHash,
                  });

                  if (response.success && !response.duplicate && response.item) {
                    refreshStats();
                    addToast({
                      message: "Screenshot captured!",
                      type: "success",
                      image: dataUrl,
                    });
                  }
                };
                reader.readAsDataURL(blob);
              }
            }
            return; // Image found, don't check text
          }

          // Check for text
          if (clipItem.types.includes("text/plain")) {
            const blob = await clipItem.getType("text/plain");
            const text = await blob.text();

            if (text && text.trim() && text.trim() !== lastCapturedRef.current) {
              const alreadyExists = items.some((item) => item.content.trim() === text.trim());
              if (!alreadyExists) {
                lastCapturedRef.current = text.trim();

                const response = await window.__TAURI__.invoke("capture_clipboard", {
                  content: text,
                  sourceUrl: "",
                  sourceTitle: "",
                });

                if (response.success && !response.duplicate && response.item) {
                  refreshStats();
                  addToast({
                    message: "Text copied!",
                    type: "success",
                    previewUrl: text.slice(0, 50) + (text.length > 50 ? "..." : ""),
                  });
                }
              }
            }
          }
        }
      } catch {
        // Fallback to text-only if clipboard.read() fails
        try {
          const text = await navigator.clipboard.readText();
          if (text && text.trim() && text.trim() !== lastCapturedRef.current) {
            const alreadyExists = items.some((item) => item.content.trim() === text.trim());
            if (!alreadyExists) {
              lastCapturedRef.current = text.trim();
              const response = await window.__TAURI__.invoke("capture_clipboard", {
                content: text,
                sourceUrl: "",
                sourceTitle: "",
              });
              if (response.success && !response.duplicate && response.item) {
                refreshStats();
                addToast({
                  message: "Text copied!",
                  type: "success",
                  previewUrl: text.slice(0, 50) + (text.length > 50 ? "..." : ""),
                });
              }
            }
          }
        } catch {
          // Ignore
        }
      }
    };

    // Poll every 1 second
    const pollInterval = setInterval(pollClipboard, 1000);

    // Listen for new items added by content script (as backup)
    const messageListener = (message: { type: string; payload?: { item?: Clip } }) => {
      if (message.type === "ITEM_ADDED" && message.payload?.item) {
        // Check if not already in items to avoid duplicates
        const alreadyExists = items.some((item) => item.id === message.payload?.item?.id);
        if (!alreadyExists) {
          addItem(message.payload.item);
          refreshStats();
          lastCapturedRef.current = message.payload.item.content.trim();
        }
      }
    };

    // Use Tauri event listener instead of chrome.runtime.onMessage
    const unsubPromise = onSnipCaptured((e) => {
      const newItem = snipToClip(e.snip);
      const alreadyExists = items.some((item) => item.id === newItem.id);
      if (!alreadyExists) {
        addItem(newItem);
        refreshStats();
      }
    });

    // Cleanup
    return () => {
      clearInterval(pollInterval);
      unsubPromise.then((f) => f());
    };
  }, []); // Empty deps - only run on mount/unmount

  const handleManualCapture = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        await captureClipboard(text);
        fetchItems();
        refreshStats();
        addToast({ message: "Clipboard captured!", type: "success" });
      } else {
        addToast({ message: "Clipboard is empty", type: "info" });
      }
    } catch (err) {
      addToast({ message: "Cannot access clipboard. Try copying something first.", type: "error" });
    }
  };

  return (
    <div className="w-[400px] h-[600px] flex flex-col bg-gray-950 overflow-hidden">
      {/* Header */}
      <Header onCaptureClick={handleManualCapture} />

      {/* Search */}
      <SearchBar />

      {/* Filter Tabs */}
      <FilterTabs />

      {/* Folder List */}
      <FolderList />

      {/* Content - Fixed scroll container */}
      <div
        className="flex-1 custom-scrollbar px-4 py-3 space-y-3"
        style={{
          overflowY: "scroll",
          overflowX: "hidden",
          overscrollBehavior: "none",
          minHeight: 0,
        }}
      >
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-8 h-8 border-3 border-violet-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredItems.length === 0 ? (
          <EmptyState onCapture={handleManualCapture} />
        ) : (
          filteredItems.map((item) => (
            <ClipboardCard key={item.id} item={item} />
          ))
        )}
      </div>

      {/* Footer */}
      <Footer />

      {/* Toasts */}
      <div className="fixed bottom-16 right-4 space-y-2 z-50">
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} />
        ))}
      </div>

      {/* Conversion Modal */}
      {showConversionModal && selectedItem && (
        <ConversionModal
          item={selectedItem}
          onClose={() => setShowConversionModal(false)}
        />
      )}
    </div>
  );
}