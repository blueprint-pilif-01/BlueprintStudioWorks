import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./kit";

type SignaturePadProps = {
  /** Receives the drawing as a PNG data URL after every stroke, and an empty string when the pad is cleared. */
  onCapture: (dataUrl: string) => void;
  className?: string;
};

// The ink that ends up in the PDF: dark on white in both themes.
const INK = "#0f1730";

/** A box to sign in with the finger or the mouse. Styles: dashboard-contracts.css (.bp-ctr-pad). */
export function SignaturePad({ onCapture, className }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const drawnRef = useRef(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // The parent may pass a new function on every render; the canvas setup must not restart because of it.
  const onCaptureRef = useRef(onCapture);
  useEffect(() => {
    onCaptureRef.current = onCapture;
  });

  const getPoint = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    // The 2D context is already scaled by devicePixelRatio (see resize()), so we
    // draw in CSS pixels. Multiplying by canvas.width/rect.width here would
    // double-apply DPR and push strokes off-canvas on HiDPI screens.
    if ("touches" in e) {
      const touch = e.touches[0];
      if (!touch) return null;
      return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  const draw = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      if (!drawingRef.current) return;
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      const pt = getPoint(e);
      if (!pt) return;
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      if (!drawnRef.current) {
        drawnRef.current = true;
        setHasDrawn(true);
      }
    },
    [getPoint]
  );

  const startDraw = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      const pt = getPoint(e);
      const ctx = canvasRef.current?.getContext("2d");
      if (!pt || !ctx) return;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      drawingRef.current = true;
      setIsDrawing(true);
    },
    [getPoint]
  );

  const endDraw = useCallback(() => {
    // Leaving the box with the mouse without having drawn anything must not hand over a blank image.
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas || !drawnRef.current) return;
    try {
      const dataUrl = canvas.toDataURL("image/png");
      if (dataUrl && dataUrl.length > 100) onCaptureRef.current(dataUrl);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      // Phones fire "resize" while scrolling; only a real change of size needs the canvas rebuilt.
      if (canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // Resizing a canvas wipes it, so a drawing that was there is gone: say so instead of keeping a stale one.
      if (drawnRef.current) {
        drawnRef.current = false;
        setHasDrawn(false);
        onCaptureRef.current("");
      }
    };

    resize();
    // Watching the canvas itself also covers a pad that was laid out hidden and is shown later.
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const clear = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    drawnRef.current = false;
    drawingRef.current = false;
    setHasDrawn(false);
    setIsDrawing(false);
    onCaptureRef.current("");
  }, []);

  return (
    <div className={cn("bp-ctr-pad", className)}>
      <div className="bp-ctr-pad-area">
        <span className="bp-ctr-pad-line" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={hasDrawn ? "Semnătura desenată" : "Loc pentru semnătură, gol. Se desenează cu degetul sau cu mouse-ul."}
          data-cursor="native"
          onMouseDown={startDraw}
          onMouseMove={isDrawing ? draw : undefined}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={isDrawing ? draw : undefined}
          onTouchEnd={endDraw}
          onTouchCancel={endDraw}
          style={{ touchAction: "none" }}
        />
        {!hasDrawn && (
          <span className="bp-ctr-pad-hint" aria-hidden="true">
            Semnează aici, cu degetul sau cu mouse-ul
          </span>
        )}
      </div>
      <Button variant="ghost" size="sm" icon={RotateCcw} onClick={clear} disabled={!hasDrawn}>
        Șterge și semnează din nou
      </Button>
    </div>
  );
}
