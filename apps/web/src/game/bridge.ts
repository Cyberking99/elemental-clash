import type {
  GameBridgeEventName,
  GameBridgeEvents,
  GameBridgeListener,
} from "@elemental-clash/shared";

export class GameBridge {
  private readonly listeners = new Map<
    GameBridgeEventName,
    Set<GameBridgeListener<GameBridgeEventName>>
  >();

  on<K extends GameBridgeEventName>(event: K, listener: GameBridgeListener<K>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    const wrapped = listener as GameBridgeListener<GameBridgeEventName>;
    bucket.add(wrapped);
    return () => {
      bucket?.delete(wrapped);
    };
  }

  emit<K extends GameBridgeEventName>(event: K, payload: GameBridgeEvents[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const listener of bucket) {
      listener(payload);
    }
  }
}

export const gameBridge = new GameBridge();
