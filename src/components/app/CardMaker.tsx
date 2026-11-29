import { useEffect, useRef, useState } from "react";
import { C, ChipRow } from "./kit";

/**
 * A greeting card made on the phone: pick a design, add your words, share the picture.
 * The card is drawn on a canvas, so it can be shared as a real image through the phone's share sheet.
 */
const DESIGNS = [
  { id: "forest", name: "Forest", bg: "#263D35", ink: "#FFFFFF", accent: "#E7B93B", pattern: "rgba(0,0,0,.18)" },
  { id: "ivory", name: "Ivory", bg: "#F4EFE5", ink: "#39243F", accent: "#B8892A", pattern: "rgba(57,36,63,.06)" },
  { id: "gold", name: "Gold", bg: "#E7B93B", ink: "#1F1B16", accent: "#39243F", pattern: "rgba(255,255,255,.18)" },
  { id: "plum", name: "Plum", bg: "#39243F", ink: "#FFFFFF", accent: "#E7B93B", pattern: "rgba(255,255,255,.06)" },
] as const;
type Design = (typeof DESIGNS)[number];

const W = 1080;
const H = 1350;

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${word}` : word;
      if (ctx.measureText(t).width > max && line) {
        lines.push(line);
        line = word;
      } else line = t;
    }
    lines.push(line);
  }
  return lines;
}

function draw(canvas: HTMLCanvasElement, d: Design, headline: string, body: string, bow: HTMLImageElement | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = d.bg;
  ctx.fillRect(0, 0, W, H);
  if (bow) {
    ctx.globalAlpha = 1;
    for (let y = 0; y < H + 120; y += 190)
      for (let x = (y / 190) % 2 ? 0 : 95; x < W + 120; x += 190) {
        ctx.save();
        ctx.fillStyle = d.pattern;
        ctx.translate(x, y);
        ctx.globalAlpha = 1;
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      }
  }
  // double frame
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 54, W - 108, H - 108);
  ctx.globalAlpha = 0.45;
  ctx.strokeRect(74, 74, W - 148, H - 148);
  ctx.globalAlpha = 1;
  // bow
  if (bow) {
    const bw = 300;
    const bh = (bow.height / bow.width) * bw;
    if (d.id === "gold" || d.id === "ivory") {
      ctx.save();
      ctx.filter = d.id === "gold" ? "brightness(.25)" : "none";
      ctx.drawImage(bow, W / 2 - bw / 2, 190, bw, bh);
      ctx.restore();
    } else ctx.drawImage(bow, W / 2 - bw / 2, 190, bw, bh);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = d.ink;
  ctx.font = "500 92px 'EB Garamond', Georgia, serif";
  const head = wrap(ctx, headline, W - 260);
  let y = 560;
  for (const l of head) {
    ctx.fillText(l, W / 2, y);
    y += 100;
  }
  ctx.fillStyle = d.accent;
  ctx.fillRect(W / 2 - 50, y - 38, 100, 4);
  y += 34;
  ctx.fillStyle = d.ink;
  ctx.font = "400 44px 'Parkinsans', 'Segoe UI', system-ui, sans-serif";
  const lines = wrap(ctx, body || "Your words go here.", W - 300).slice(0, 9);
  if (!body) ctx.globalAlpha = 0.45;
  for (const l of lines) {
    ctx.fillText(l, W / 2, y + 40);
    y += 64;
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = d.accent;
  ctx.font = "400 34px 'EB Garamond', Georgia, serif";
  ctx.fillText("Boxed by Dweenie · We exist for the love of gifting", W / 2, H - 110);
}

export function CardMaker({
  headline,
  text,
  first,
  onShared,
}: {
  headline: string;
  text: string;
  first: string;
  onShared: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [design, setDesign] = useState<Design>(DESIGNS[0]);
  const [bow, setBow] = useState<HTMLImageElement | null>(null);
  const [fontsReady, setFontsReady] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    const img = new Image();
    img.onload = () => setBow(img);
    img.src = "/brand/bow-gold.svg";
    void Promise.all([
      document.fonts.load("500 92px 'EB Garamond'"),
      document.fonts.load("400 44px 'Parkinsans'"),
    ]).then(() => setFontsReady((n) => n + 1));
  }, []);
  useEffect(() => {
    if (ref.current) draw(ref.current, design, headline, text.trim(), bow);
  }, [design, headline, text, bow, fontsReady]);

  const blob = () => new Promise<Blob | null>((res) => ref.current?.toBlob(res, "image/png"));
  const share = async () => {
    setBusy(true);
    setNote("");
    try {
      const b = await blob();
      if (!b) throw new Error("no image");
      const file = new File([b], `card-for-${first.toLowerCase()}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], ...(text.trim() ? { text: text.trim() } : {}) });
        onShared();
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = file.name;
        a.click();
        setNote("Card saved to your device. Attach it in WhatsApp, email or any app.");
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setNote("We couldn't share the card. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="a-eye" style={{ fontSize: 11, marginBottom: 8 }}>
        Pick a design
      </div>
      <ChipRow label="Card designs">
        {DESIGNS.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={design.id === d.id}
            onClick={() => setDesign(d)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 44,
              padding: "0 14px 0 8px",
              borderRadius: 999,
              border: `1.5px solid ${design.id === d.id ? C.plum : C.line}`,
              background: "#FFFFFF",
              font: "inherit",
              fontSize: 13.5,
              fontWeight: design.id === d.id ? 700 : 500,
              cursor: "pointer",
            }}
          >
            <span aria-hidden style={{ width: 28, height: 28, borderRadius: "50%", background: d.bg, border: `2px solid ${d.accent}` }} />
            {d.name}
          </button>
        ))}
      </ChipRow>
      <canvas
        ref={ref}
        width={W}
        height={H}
        role="img"
        aria-label={`Greeting card preview: ${headline}. ${text.trim()}`}
        style={{ width: "100%", maxWidth: 340, aspectRatio: `${W}/${H}`, display: "block", margin: "14px auto 0", borderRadius: 14, boxShadow: "0 22px 40px -22px rgba(31,27,22,.5)" }}
      />
      <button
        type="button"
        className="a-abtn a-lg"
        disabled={busy}
        onClick={() => void share()}
        style={{ width: "100%", marginTop: 16, background: C.plum, color: "#FFFFFF", borderRadius: 14, minHeight: 54, fontSize: 15 }}
      >
        {busy ? "Preparing…" : "Share card"}
      </button>
      {note && (
        <div role="status" style={{ marginTop: 10, fontSize: 13, color: C.muted, textAlign: "center" }}>
          {note}
        </div>
      )}
    </div>
  );
}
