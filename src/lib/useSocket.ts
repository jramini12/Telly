import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ClientMessage, ServerMessage } from "../../server/protocol.ts";

/** A connection that comes back by itself, including straight after a phone is unlocked. */
export function useSocket(onOpen: () => ClientMessage | null, onMessage: (m: ServerMessage) => void) {
  const [online, setOnline] = useState(false);
  const [replaced, setReplaced] = useState(false);
  const build = useRef<string | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const opened = useEffectEvent(onOpen);
  const received = useEffectEvent(onMessage);

  useEffect(() => {
    let stopped = false;
    let wait = 400;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      clearTimeout(timer);
      if (stopped) return;
      const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
      socket.current = ws;
      ws.onopen = () => {
        wait = 400;
        setOnline(true);
        const hello = opened();
        if (hello) ws.send(JSON.stringify(hello));
      };
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as ServerMessage;
        if (m.t !== "hello") return received(m);
        // The server came back as a newer version, so this page needs its new code.
        if (build.current && build.current !== m.build) location.reload();
        build.current = m.build;
      };
      ws.onclose = (e) => {
        if (socket.current !== ws || stopped) return;
        setOnline(false);
        if (e.code === 4000) {
          stopped = true;
          setReplaced(true);
          return;
        }
        timer = setTimeout(connect, wait);
        wait = Math.min(wait * 1.7, 4000);
      };
    };
    const wake = () => {
      if (document.visibilityState === "visible" && socket.current?.readyState !== WebSocket.OPEN) connect();
    };
    connect();
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      socket.current?.close();
    };
  }, []);

  const send = useCallback((m: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(m));
  }, []);
  return { online, replaced, send };
}
