import { useState } from "react";
import { SPIRITS, type GameId } from "@shared";
import { Avatar, Button, TextField, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { COLORS } from "@/lib/session";
import { playSound } from "@/lib/sound";
import { SHAPES } from "@/pixel/spirits";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

export type Flow = { mode: "create"; game?: GameId } | { mode: "join"; code: string };

/** Name and pebble, then straight into the room. Everything is remembered, so
 *  a returning player only has to press the button. */
export function JoinFlow({ flow, onClose }: { flow: Flow | null; onClose: () => void }) {
  const t = useT();
  const title = !flow || flow.mode === "create" ? t("join.createTitle") : t("join.joinTitle", { code: flow.code });
  return (
    <Sheet open={!!flow} onClose={onClose} title={title}>
      {flow && <Form flow={flow} />}
    </Sheet>
  );
}

function Form({ flow }: { flow: Flow }) {
  const t = useT();
  const identity = useStore((s) => s.identity);
  const setIdentity = useStore((s) => s.setIdentity);
  const createRoom = useStore((s) => s.createRoom);
  const joinRoom = useStore((s) => s.joinRoom);

  const [name, setName] = useState(identity.name);
  const [avatar, setAvatar] = useState(identity.avatar);
  const [color, setColor] = useState(identity.color);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError(t("join.errName"));
    setBusy(true);
    setError(null);
    setIdentity({ name: trimmed, avatar, color });
    const res = flow.mode === "create" ? await createRoom(flow.game) : await joinRoom(flow.code.toUpperCase());
    setBusy(false);
    if (!res.ok) setError(res.reason); // on success the store opens the room
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-5"
    >
      <div className="flex items-end gap-4 pt-2">
        <Avatar spirit={avatar} color={color} size={80} />
        <label className="min-w-0 flex-1">
          <span className="mb-1 block">{t("join.name")}</span>
          <TextField
            autoFocus={!identity.name}
            value={name}
            maxLength={24}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder={t("join.namePh")}
            autoComplete="nickname"
            enterKeyHint="go"
          />
        </label>
      </div>

      <fieldset>
        <legend className="mb-2">{t("join.pick")}</legend>
        <div className="grid grid-cols-8 gap-x-1 gap-y-1.5 max-xs:grid-cols-6">
          {SPIRITS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => {
                setAvatar(a);
                playSound("spirit", { n: SHAPES[a].note });
              }}
              aria-label={t(`spirit.${a}`)}
              title={t(`spirit.${a}`)}
              aria-pressed={a === avatar}
              className={cx("grid min-h-11 place-items-center", a === avatar ? "outline-3 outline-hot" : "opacity-85 hover:opacity-100")}
            >
              <Avatar spirit={a} color={a === avatar ? color : "#8d829c"} size={42} />
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="sr-only">{t("join.color")}</legend>
        <div className="grid grid-cols-8 gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={t("join.color")}
              aria-pressed={c === color}
              className="grid min-h-11 place-items-center"
            >
              <span className={cx("h-8 w-8 max-w-full", c === color && "outline-3 outline-offset-3 outline-hot")} style={{ background: c }} />
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="bg-bad px-4 py-2.5 text-night">
          {error}
        </p>
      )}

      <Button full size="lg" type="submit" disabled={busy}>
        {busy ? t("common.oneSec") : flow.mode === "create" ? t("join.createBtn") : t("join.joinBtn")}
      </Button>
    </form>
  );
}
