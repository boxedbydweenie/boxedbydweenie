import { useRef, type ReactNode } from "react";
import type { Person } from "@/types/calendar";

/**
 * Every person gets a friendly illustrated avatar. A real photo, if one is added, takes its place.
 * The avatar is chosen by the customer, or picked automatically from the person's id so it never changes.
 */
type Style = "short" | "long" | "afro" | "bun" | "hijab" | "cap" | "bald" | "curls";
type Look = { id: string; bg: string; skin: string; hair: string; outfit: string; style: Style; beard?: boolean };

const SKIN = ["#F2CDAA", "#E2B08A", "#C98F63", "#A66B45", "#7B4A2E", "#5A3220"];
export const AVATARS: Look[] = [
  { id: "a1", bg: "#F3C9C0", skin: SKIN[3]!, hair: "#1E1613", outfit: "#39243F", style: "short" },
  { id: "a2", bg: "#CFE3DA", skin: SKIN[4]!, hair: "#17110F", outfit: "#B7922B", style: "afro" },
  { id: "a3", bg: "#F6E3A8", skin: SKIN[2]!, hair: "#2A1B14", outfit: "#83252C", style: "long" },
  { id: "a4", bg: "#D3D8EE", skin: SKIN[5]!, hair: "#120D0B", outfit: "#263868", style: "curls" },
  { id: "a5", bg: "#E9D5EE", skin: SKIN[3]!, hair: "#E9D5EE", outfit: "#263D35", style: "hijab" },
  { id: "a6", bg: "#F9D9C4", skin: SKIN[1]!, hair: "#3B2418", outfit: "#EB826C", style: "bun" },
  { id: "a7", bg: "#CBE2EA", skin: SKIN[4]!, hair: "#17110F", outfit: "#39243F", style: "short", beard: true },
  { id: "a8", bg: "#F1E3C6", skin: SKIN[0]!, hair: "#6B3F22", outfit: "#86BAA3", style: "long" },
  { id: "a9", bg: "#D5E8D0", skin: SKIN[5]!, hair: "#120D0B", outfit: "#E7B93B", style: "bald", beard: true },
  { id: "a10", bg: "#F5CFD6", skin: SKIN[2]!, hair: "#2A1B14", outfit: "#263868", style: "afro" },
  { id: "a11", bg: "#DCD6F0", skin: SKIN[3]!, hair: "#9D9AA6", outfit: "#83252C", style: "cap" },
  { id: "a12", bg: "#FBE6B5", skin: SKIN[4]!, hair: "#B9C2C9", outfit: "#263D35", style: "curls" },
];

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const defaultAvatar = (id: string) => AVATARS[hash(id) % AVATARS.length]!.id;
const lookOf = (avatar: string | undefined, id: string) =>
  AVATARS.find((a) => a.id === avatar) ?? AVATARS.find((a) => a.id === defaultAvatar(id))!;

function Drawing({ l }: { l: Look }) {
  const back: ReactNode =
    l.style === "long" ? (
      <path d="M27 46C25 24 39 17 50 17s25 7 23 29l2 36H25z" fill={l.hair} />
    ) : l.style === "afro" ? (
      <circle cx="50" cy="38" r="29" fill={l.hair} />
    ) : l.style === "curls" ? (
      <g fill={l.hair}>
        <circle cx="34" cy="32" r="12" />
        <circle cx="50" cy="26" r="13" />
        <circle cx="66" cy="32" r="12" />
        <circle cx="29" cy="46" r="9" />
        <circle cx="71" cy="46" r="9" />
      </g>
    ) : l.style === "bun" ? (
      <circle cx="50" cy="15" r="9" fill={l.hair} />
    ) : l.style === "hijab" ? (
      <path d="M50 13C29 13 25 34 27 53c1 15 9 24 23 24s22-9 23-24c2-19-2-40-23-40z" fill={l.outfit} />
    ) : null;
  const front: ReactNode =
    l.style === "short" || l.style === "long" || l.style === "bun" ? (
      <path d="M31 45C29 26 41 21 50 21s21 5 19 24c-4-8-10-11-19-11s-15 3-19 11z" fill={l.hair} />
    ) : l.style === "afro" ? (
      <path d="M32 40c1-12 9-17 18-17s17 5 18 17c-5-5-11-7-18-7s-13 2-18 7z" fill={l.hair} />
    ) : l.style === "curls" ? (
      <path d="M32 40c2-9 9-12 18-12s16 3 18 12c-5-4-11-5-18-5s-13 1-18 5z" fill={l.hair} />
    ) : l.style === "cap" ? (
      <g>
        <path d="M30 41c1-17 11-21 20-21s19 4 20 21z" fill={l.outfit} />
        <path d="M30 41h46c0 3-3 4-6 4H30z" fill={l.outfit} />
      </g>
    ) : null;
  const hijab = l.style === "hijab";
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style={{ display: "block" }}>
      <rect width="100" height="100" fill={l.bg} />
      <path d="M10 100c2-24 18-30 40-30s38 6 40 30z" fill={hijab ? l.outfit : l.outfit} />
      {back}
      <rect x="43" y="58" width="14" height="17" rx="6" fill={l.skin} />
      <ellipse cx="50" cy={hijab ? 49 : 47} rx={hijab ? 16 : 19} ry={hijab ? 18 : 21} fill={l.skin} />
      {front}
      {l.beard && <path d="M32 52c0 14 8 20 18 20s18-6 18-20c-4 6-9 8-18 8s-14-2-18-8z" fill={l.hair} opacity=".92" />}
      <circle cx={hijab ? 44 : 42.5} cy="47" r="2" fill="#2A2220" />
      <circle cx={hijab ? 56 : 57.5} cy="47" r="2" fill="#2A2220" />
      <path d={l.beard ? "M45 58q5 3 10 0" : "M44 56q6 5 12 0"} fill="none" stroke={l.beard ? "#F4EFE5" : "#2A2220"} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

type FaceProps = { person: Pick<Person, "id" | "name"> & { photo?: string | undefined; avatar?: string | undefined }; size: number; ring?: string };

/** The round picture for a person: their photo if they have one, otherwise their avatar. */
export function PersonFace({ person, size, ring }: FaceProps) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        overflow: "hidden",
        display: "inline-block",
        lineHeight: 0,
        ...(ring ? { boxShadow: `0 0 0 2px ${ring}` } : {}),
      }}
    >
      {person.photo ? (
        <img src={person.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      ) : (
        <Drawing l={lookOf(person.avatar, person.id)} />
      )}
    </span>
  );
}

/** One avatar by id, for the picker. */
export function AvatarPreview({ id, size }: { id: string; size: number }) {
  const l = AVATARS.find((a) => a.id === id) ?? AVATARS[0]!;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", display: "inline-block", lineHeight: 0, flexShrink: 0 }}>
      <Drawing l={l} />
    </span>
  );
}

/** Squares a photo and shrinks it to 240px, so it stays small enough to save with the account. */
export function resizePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 240;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext("2d")?.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

/** Pick an avatar or upload a photo. Used for the customer's own picture. */
export function PicturePicker({
  id,
  name,
  photo,
  avatar,
  onChange,
}: {
  id: string;
  name: string;
  photo?: string | undefined;
  avatar?: string | undefined;
  onChange: (v: { photo?: string | undefined; avatar?: string | undefined }) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const current = avatar ?? defaultAvatar(id);
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <PersonFace person={{ id, name, photo, avatar }} size={72} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={() => file.current?.click()} className="a-abtn a-line" style={{ minHeight: 40, padding: "0 16px", fontSize: 13 }}>
            {photo ? "Change photo" : "Upload a photo"}
          </button>
          {photo && (
            <button type="button" onClick={() => onChange({ avatar, photo: undefined })} className="a-abtn a-line" style={{ minHeight: 40, padding: "0 16px", fontSize: 13 }}>
              Remove photo
            </button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void resizePhoto(f).then((p) => onChange({ photo: p, avatar })).catch(() => {});
            e.target.value = "";
          }}
        />
      </div>
      <div className="a-chiprow" role="group" aria-label="Avatars" style={{ marginTop: 12 }}>
        {AVATARS.map((a) => {
          const on = !photo && current === a.id;
          return (
            <button
              key={a.id}
              type="button"
              aria-pressed={on}
              aria-label={`Avatar ${a.id.slice(1)}`}
              onClick={() => onChange({ avatar: a.id, photo: undefined })}
              style={{ border: 0, padding: 3, borderRadius: "50%", background: on ? "#39243F" : "transparent", cursor: "pointer", lineHeight: 0, boxShadow: on ? "0 0 0 2px #E7B93B" : "none" }}
            >
              <AvatarPreview id={a.id} size={46} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
