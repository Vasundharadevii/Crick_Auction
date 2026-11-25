import React, { useEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut, RotateCcw, Check, Move } from "lucide-react";

interface Props {
  open: boolean;
  file: File | null;
  aspectRatio: number; // e.g., 3/4 for player portrait, 1 for square team logo
  outputWidth?: number;
  outputHeight?: number;
  shape?: "rect" | "circle";
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File, previewUrl: string) => void;
}

export const ImageCropModal: React.FC<Props> = ({
  open,
  file,
  aspectRatio,
  outputWidth = 600,
  outputHeight = 600,
  shape = "rect",
  title = "Crop Image",
  onCancel,
  onConfirm,
}) => {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number }>({
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
  });

  const frameWidth = aspectRatio >= 1 ? 300 : 255;
  const frameHeight = Math.round(frameWidth / aspectRatio);

  useEffect(() => {
    if (!open || !file) {
      setImageEl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageEl(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [open, file]);

  if (!open || !file) return null;

  const baseScale = imageEl
    ? Math.max(frameWidth / imageEl.naturalWidth, frameHeight / imageEl.naturalHeight)
    : 1;
  const effectiveScale = baseScale * zoom;

  const clampOffset = (nx: number, ny: number, z: number) => {
    if (!imageEl) return { x: 0, y: 0 };
    const sc = baseScale * z;
    const dispW = imageEl.naturalWidth * sc;
    const dispH = imageEl.naturalHeight * sc;
    const maxX = Math.max(0, (dispW - frameWidth) / 2);
    const maxY = Math.max(0, (dispH - frameHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom));
  };

  const handlePointerUp = () => setDragging(false);

  const handleZoomChange = (newZoom: number) => {
    const clampedZ = Math.max(1, Math.min(3, newZoom));
    setZoom(clampedZ);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ));
  };

  const handleSaveCrop = () => {
    if (!imageEl) return;
    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clean neutral backdrop for transparent PNGs if exported as JPEG/PNG
    const isPng = file.type === "image/png" || shape === "circle";
    if (!isPng) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outputWidth, outputHeight);
    }

    const dispW = imageEl.naturalWidth * effectiveScale;
    const dispH = imageEl.naturalHeight * effectiveScale;
    const imgLeft = frameWidth / 2 - dispW / 2 + offset.x;
    const imgTop = frameHeight / 2 - dispH / 2 + offset.y;

    // Map crop frame [0..frameWidth, 0..frameHeight] onto source image coordinates
    const sx = (0 - imgLeft) / effectiveScale;
    const sy = (0 - imgTop) / effectiveScale;
    const sWidth = frameWidth / effectiveScale;
    const sHeight = frameHeight / effectiveScale;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(imageEl, sx, sy, sWidth, sHeight, 0, 0, outputWidth, outputHeight);

    const mime = isPng ? "image/png" : "image/jpeg";
    const ext = isPng ? "png" : "jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "");

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const croppedFile = new File([blob], `${baseName}_cropped.${ext}`, { type: mime });
        const previewUrl = URL.createObjectURL(blob);
        onConfirm(croppedFile, previewUrl);
      },
      mime,
      0.92
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
      <div className="surface-elevated rounded-2xl max-w-md w-full p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <Move className="w-3.5 h-3.5" /> Drag to reposition, use slider to zoom
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive Crop Stage */}
        <div className="mt-5 flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: frameWidth, height: frameHeight }}
            className={`relative overflow-hidden bg-slate-100 border-2 border-teal-600 select-none touch-none ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            } ${shape === "circle" ? "rounded-full" : "rounded-xl"}`}
          >
            {imageEl && (
              <img
                src={imageEl.src}
                alt="Crop preview"
                draggable={false}
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: imageEl.naturalWidth * effectiveScale,
                  height: imageEl.naturalHeight * effectiveScale,
                  maxWidth: "none",
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  pointerEvents: "none",
                }}
              />
            )}
            {/* Subtle rule-of-thirds crop guide */}
            <div className="pointer-events-none absolute inset-0 border border-white/60" />
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            className="flex-1 accent-teal-700 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
            title="Reset position"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveCrop}
            className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Check className="w-4 h-4" /> Apply Crop
          </button>
        </div>
      </div>
    </div>
  );
};
