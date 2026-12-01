import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DataConnection, Peer } from "peerjs";
import { generateRoomCode } from "@/features/espace-games/lib/room";

export type PeerRole = "host" | "guest";
export type PeerStatus = "idle" | "connecting" | "waiting" | "connected" | "closed";
export type PeerError = "room-not-found" | "network";

const PEER_ID_PREFIX = "vache-toro-";
const MAX_HOST_ATTEMPTS = 3;
const JOIN_TIMEOUT_MS = 15_000;
const GOODBYE = "vache-toro:goodbye";
const GOODBYE_FLUSH_MS = 300;

interface PeerConnectionOptions<M> {
  /** Keeps each game's rooms separate on the shared signaling server. */
  gameId: string;
  parse: (data: unknown) => M | null;
  onOpen: (role: PeerRole, send: (message: M) => void) => void;
  onMessage: (message: M, send: (message: M) => void) => void;
}

/**
 * A single peer-to-peer data channel through the public PeerJS signaling server.
 * The host registers `vache-toro-<game id>-<room code>`; the guest connects to that ID.
 * PeerJS is imported on demand so solo players never download it.
 */
export function usePeerConnection<M>(options: PeerConnectionOptions<M>) {
  const peerId = (code: string) => `${PEER_ID_PREFIX}${options.gameId}-${code}`;
  const [status, setStatus] = useState<PeerStatus>("idle");
  const [error, setError] = useState<PeerError | null>(null);
  const [role, setRole] = useState<PeerRole | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);

  const peerRef = useRef<Peer | null>(null);
  const connectionRef = useRef<DataConnection | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Bumped on every teardown so async work from an abandoned attempt can tell it's stale. */
  const sessionRef = useRef(0);
  const optionsRef = useRef(options);

  useLayoutEffect(() => {
    optionsRef.current = options;
  });

  const send = useCallback((message: M) => {
    if (connectionRef.current?.open) void connectionRef.current.send(message);
  }, []);

  /**
   * Closes everything. If a channel is open, a goodbye is sent first and the peer is
   * destroyed shortly after, so the opponent learns about it immediately instead of
   * waiting for WebRTC to time out.
   */
  const teardown = useCallback(() => {
    sessionRef.current = (sessionRef.current ?? 0) + 1;
    if (timeoutRef.current != null) clearTimeout(timeoutRef.current);
    const peer = peerRef.current;
    const connection = connectionRef.current;
    peerRef.current = null;
    connectionRef.current = null;
    if (connection?.open) {
      void connection.send(GOODBYE);
      setTimeout(() => peer?.destroy(), GOODBYE_FLUSH_MS);
    } else {
      peer?.destroy();
    }
  }, []);

  useEffect(() => {
    window.addEventListener("pagehide", teardown);
    return () => {
      window.removeEventListener("pagehide", teardown);
      teardown();
    };
  }, [teardown]);

  function fail(peer: Peer, reason: PeerError) {
    if (peerRef.current !== peer) return;
    teardown();
    setError(reason);
    setStatus("idle");
  }

  function attach(peer: Peer, connection: DataConnection, nextRole: PeerRole) {
    connectionRef.current = connection;
    connection.on("open", () => {
      if (peerRef.current !== peer) return;
      if (timeoutRef.current != null) clearTimeout(timeoutRef.current);
      setStatus("connected");
      optionsRef.current?.onOpen(nextRole, send);
    });
    connection.on("data", (data) => {
      if (data === GOODBYE) {
        if (connectionRef.current === connection) setStatus("closed");
        return;
      }
      const opts = optionsRef.current;
      if (!opts) return;
      const message = opts.parse(data);
      if (message !== null) opts.onMessage(message, send);
    });
    connection.on("close", () => {
      if (connectionRef.current === connection) setStatus("closed");
    });
  }

  async function createPeer(id?: string): Promise<Peer | null> {
    const session = sessionRef.current;
    const { Peer } = await import("peerjs");
    if (session !== sessionRef.current) return null;
    const peer = id ? new Peer(id) : new Peer();
    peerRef.current = peer;
    peer.on("disconnected", () => {
      // Losing the signaling server doesn't affect an open data channel.
      if (!peer.destroyed && connectionRef.current === null) peer.reconnect();
    });
    return peer;
  }

  async function host(attempt = 1) {
    teardown();
    setError(null);
    setRole("host");
    setRoomCode(null);
    setStatus("connecting");

    const code = generateRoomCode();
    const peer = await createPeer(peerId(code));
    if (!peer) return;

    peer.on("open", () => {
      setRoomCode(code);
      setStatus("waiting");
    });
    peer.on("connection", (connection) => {
      if (connectionRef.current) {
        connection.on("open", () => connection.close());
        return;
      }
      attach(peer, connection, "host");
    });
    peer.on("error", (err) => {
      if (connectionRef.current?.open) return;
      if (err.type === "unavailable-id" && attempt < MAX_HOST_ATTEMPTS) {
        if (peerRef.current === peer) void host(attempt + 1);
        return;
      }
      fail(peer, "network");
    });
  }

  async function join(code: string) {
    teardown();
    setError(null);
    setRole("guest");
    setRoomCode(code);
    setStatus("connecting");

    const peer = await createPeer();
    if (!peer) return;

    timeoutRef.current = setTimeout(() => fail(peer, "network"), JOIN_TIMEOUT_MS);
    peer.on("open", () => {
      attach(peer, peer.connect(peerId(code), { reliable: true, serialization: "json" }), "guest");
    });
    peer.on("error", (err) => {
      if (connectionRef.current?.open) return;
      fail(peer, err.type === "peer-unavailable" ? "room-not-found" : "network");
    });
  }

  function leave() {
    teardown();
    setError(null);
    setRole(null);
    setRoomCode(null);
    setStatus("idle");
  }

  return { status, error, role, roomCode, host, join, leave, send };
}
