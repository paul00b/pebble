import { useEffect, useRef, useState } from "react";
import type { RoomState } from "@shared";
import { Avatar, Button, TextField } from "./primitives";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/useT";

/** Room chat. Fills the height it's given; the message list scrolls. */
export function Chat({ room }: { room: RoomState }) {
  const t = useT();
  const youId = useStore((s) => s.youId);
  const sendChat = useStore((s) => s.sendChat);
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [room.chat.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={list} className="min-h-24 flex-1 space-y-2 overflow-y-auto overscroll-contain py-1">
        {room.chat.length === 0 && <p className="text-soft">{t("lobby.chatEmpty")}</p>}
        {room.chat.map((m) => (
          <div key={m.id} className="flex gap-2">
            <Avatar spirit={m.avatar} color={room.players.find((p) => p.id === m.playerId)?.color ?? "#8d829c"} size={28} />
            <p className="min-w-0 flex-1 break-words leading-tight">
              <span className="text-soft">{m.playerId === youId ? t("common.youCap") : m.name}</span> {m.text}
            </p>
          </div>
        ))}
      </div>
      <form
        className="mt-3 flex shrink-0 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          sendChat(text.trim());
          setText("");
        }}
      >
        <TextField value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder={t("lobby.chatPh")} aria-label={t("lobby.chatPh")} enterKeyHint="send" autoComplete="off" />
        <Button type="submit" variant="secondary" disabled={!text.trim()} aria-label={t("common.send")} className="w-12 shrink-0 text-2xl">→</Button>
      </form>
    </div>
  );
}
