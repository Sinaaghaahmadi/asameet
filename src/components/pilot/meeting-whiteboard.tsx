"use client";

import { useEffect, useRef, useState } from "react";
import { talkApi } from "@/lib/talk/api";

type Tool = "pen" | "highlighter" | "sticky" | "eraser";

interface Stroke {
  type: string;
  color?: string;
  width?: number;
  points?: { x: number; y: number }[];
  x?: number;
  y?: number;
  text?: string;
  id?: string;
}

export function MeetingWhiteboard({
  meetingId,
  onPromote,
}: {
  meetingId: string;
  onPromote: (text: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#4F46E5");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const drawing = useRef<Stroke | null>(null);
  const cursor = useRef(0);

  const redraw = (items: Stroke[]) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = "#FAFBFD";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(15,17,23,0.06)";
    for (let x = 0; x < canvas.width; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (const stroke of items) {
      if (stroke.type === "sticky" && stroke.text) {
        ctx.fillStyle = "#FEF3C7";
        ctx.fillRect(stroke.x ?? 40, stroke.y ?? 40, 160, 90);
        ctx.fillStyle = "#0F1117";
        ctx.font = "14px Vazirmatn, sans-serif";
        ctx.fillText(
          stroke.text.slice(0, 28),
          (stroke.x ?? 40) + 10,
          (stroke.y ?? 40) + 28,
        );
        continue;
      }
      if (!stroke.points?.length) continue;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color ?? "#4F46E5";
      ctx.lineWidth = stroke.width ?? 2;
      ctx.lineCap = "round";
      stroke.points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
    }
  };

  useEffect(() => {
    redraw(strokes);
  }, [strokes]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const data = await talkApi.whiteboardOps(meetingId, cursor.current);
        if (!alive || data.ops.length === 0) return;
        cursor.current = data.ops[data.ops.length - 1].id;
        setStrokes((current) => [
          ...current,
          ...data.ops.map((item) => item.op as unknown as Stroke),
        ]);
      } catch {
        /* retry */
      }
    };
    void talkApi.track({
      eventName: "whiteboard_interacted",
      roomId: meetingId,
      properties: { action: "open" },
    });
    void tick();
    const id = window.setInterval(() => void tick(), 900);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [meetingId]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  async function commit(op: Stroke) {
    setStrokes((current) => [...current, op]);
    await talkApi
      .sendWhiteboardOp(meetingId, op as unknown as Record<string, unknown>)
      .catch(() => undefined);
  }

  return (
    <div className="asa-board">
      <div className="asa-board-tools">
        {(["pen", "highlighter", "sticky", "eraser"] as Tool[]).map((item) => (
          <button
            key={item}
            type="button"
            data-active={tool === item}
            onClick={() => setTool(item)}
          >
            {item}
          </button>
        ))}
        {["#4F46E5", "#10B981", "#EF4444", "#F59E0B", "#0F1117"].map(
          (swatch) => (
            <button
              key={swatch}
              type="button"
              className="asa-swatch"
              style={{ background: swatch }}
              onClick={() => setColor(swatch)}
              aria-label={swatch}
            />
          ),
        )}
        <button
          type="button"
          onClick={() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const snapshot = canvas.toDataURL("image/png");
            void talkApi.sendWhiteboardOp(
              meetingId,
              { type: "snapshot" },
              snapshot,
            );
          }}
        >
          snapshot
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        onPointerDown={(event) => {
          const p = point(event);
          if (tool === "sticky") {
            const text = window.prompt("متن یادداشت")?.trim();
            if (!text) return;
            void commit({
              type: "sticky",
              x: p.x,
              y: p.y,
              text,
              id: crypto.randomUUID(),
            });
            return;
          }
          drawing.current = {
            type: tool,
            color: tool === "eraser" ? "#FAFBFD" : color,
            width: tool === "highlighter" ? 12 : tool === "eraser" ? 18 : 2.5,
            points: [p],
          };
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return;
          drawing.current.points = [
            ...(drawing.current.points ?? []),
            point(event),
          ];
          redraw([...strokes, drawing.current]);
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          void commit(drawing.current);
          drawing.current = null;
        }}
      />
      <div className="asa-stickies">
        {strokes
          .filter((item) => item.type === "sticky" && item.text)
          .map((item, index) => (
            <button
              key={item.id ?? `${item.text}-${index}`}
              type="button"
              onClick={() => item.text && onPromote(item.text)}
            >
              تبدیل به تسک: {item.text}
            </button>
          ))}
      </div>
    </div>
  );
}
