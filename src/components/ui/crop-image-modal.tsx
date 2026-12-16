"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import Cropper from "react-easy-crop";
import { Loader2 } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getCroppedImg } from "@/lib/crop-image";

interface CropImageModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageSrc: string;
  onCropped: (file: File) => void;
  aspect?: number;
  title?: string;
  description?: string;
  preview?: boolean;
}

export function CropImageModal({ open, onOpenChange, imageSrc, onCropped, aspect = 1, title = "Crop your photo", description, preview = false }: CropImageModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<{
    imageSrc: string;
    area: { x: number; y: number; width: number; height: number };
  } | null>(null);
  const [isCropping, setIsCropping] = useState(false);
  const [imageLoad, setImageLoad] = useState<{
    imageSrc: string;
    status: "ready" | "error";
  } | null>(null);
  const [cropperReadySrc, setCropperReadySrc] = useState<string | null>(null);
  const [cropErrorState, setCropErrorState] = useState<{
    imageSrc: string;
    message: string;
  } | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const imageReady = imageLoad?.imageSrc === imageSrc && imageLoad.status === "ready";
  const imageLoadError = imageLoad?.imageSrc === imageSrc && imageLoad.status === "error";
  const cropperReady = cropperReadySrc === imageSrc;
  const cropError =
    cropErrorState?.imageSrc === imageSrc ? cropErrorState.message : "";
  const currentCropArea =
    croppedAreaPixels?.imageSrc === imageSrc ? croppedAreaPixels.area : null;

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imageRef.current = img;
      setImageLoad({ imageSrc, status: "ready" });
    };
    img.onerror = () => {
      if (cancelled) return;
      imageRef.current = null;
      setImageLoad({ imageSrc, status: "error" });
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
      imageRef.current = null;
    };
  }, [imageSrc]);

  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const img = imageRef.current;
    const area = currentCropArea;
    if (!canvas || !img || !area) return;
    const dpr = window.devicePixelRatio || 1;
    const displaySize = 64;
    canvas.width = displaySize * dpr;
    canvas.height = displaySize * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  }, [currentCropArea]);

  useEffect(() => {
    if (preview && imageReady) drawPreview();
  }, [preview, imageReady, drawPreview]);

  const onMediaLoaded = useCallback(() => {
    setCropperReadySrc(imageSrc);
  }, [imageSrc]);

  const onCropComplete = useCallback(
    (_croppedArea: unknown, area: { x: number; y: number; width: number; height: number }) => {
      setCroppedAreaPixels({ imageSrc, area });
    },
    [imageSrc],
  );

  const handleCrop = useCallback(async () => {
    if (!currentCropArea || !cropperReady) return;
    setIsCropping(true);
    setCropErrorState(null);
    try {
      const croppedFile = await getCroppedImg(imageSrc, currentCropArea);
      onCropped(croppedFile);
      onOpenChange(false);
    } catch {
      setCropErrorState({
        imageSrc,
        message: "Could not crop the image. Please try again.",
      });
    } finally {
      setIsCropping(false);
    }
  }, [currentCropArea, cropperReady, imageSrc, onCropped, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <div className="relative h-72 w-full overflow-hidden rounded-lg bg-muted">
          {imageReady ? (
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
              onMediaLoaded={onMediaLoaded}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              {imageLoadError ? (
                <p role="alert" className="px-4 text-center text-sm text-destructive">
                  Could not load this image. Please try a different file.
                </p>
              ) : (
                <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading image" />
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">Zoom</label>
          <input
            type="range"
            min={1}
            max={3}
            step={0.1}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full"
          />
        </div>

        {cropError && imageReady && (
          <p role="alert" className="text-sm text-destructive">{cropError}</p>
        )}

        {preview && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
            <canvas
              ref={previewCanvasRef}
              className="size-16 shrink-0 rounded-lg border border-border bg-muted"
              aria-label="Final square preview"
              role="img"
            />
            <p className="text-xs text-muted-foreground">This is how your square campaign cover will look.</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isCropping}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleCrop}
            disabled={isCropping || !cropperReady || !currentCropArea}
          >
            {isCropping ? <Loader2 className="size-4 animate-spin" /> : null}
            {isCropping ? "Cropping..." : "Crop & Use"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
