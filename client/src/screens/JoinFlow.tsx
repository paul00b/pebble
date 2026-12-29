import { useState } from "react";
import type { GameId } from "@shared";
import { Avatar, Button, TextField, cx } from "@/components/primitives";
import { Sheet } from "@/components/Sheet";
import { AVATARS, COLORS } from "@/lib/session";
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
        <Avatar emoji={avatar} color={color} size={76} ring />
        <label className="min-w-0 flex-1">
          <span className="mb-1.5 block font-semibold">{t("join.name")}</span>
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
        <legend className="sr-only">{t("join.avatar")}</legend>
        <div className="grid grid-cols-8 gap-1">
          {AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAvatar(a)}
              aria-label={a}
              aria-pressed={a === avatar}
              className={cx("pebble grid aspect-square place-items-center text-2xl transition", a !== avatar && "hover:bg-ink/8")}
              style={a === avatar ? { background: color } : undefined}
            >
              {a}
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
              className="grid aspect-square place-items-center p-1"
            >
              <span
                className="pebble grid h-full w-full place-items-center text-ink"
                style={{ background: c, boxShadow: c === color ? "0 0 0 3px var(--color-ink)" : undefined }}
              />
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-control bg-bad px-4 py-2.5 font-medium text-white">
          {error}
        </p>
      )}

      <Button full size="lg" type="submit" disabled={busy}>
        {busy ? t("common.oneSec") : flow.mode === "create" ? t("join.createBtn") : t("join.joinBtn")}
      </Button>
    </form>
  );
}
