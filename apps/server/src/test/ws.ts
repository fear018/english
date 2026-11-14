import { serverMessageSchema, type ServerMessage } from '@engt/shared';
import WebSocket from 'ws';
import type { App } from '../app.js';

/** WebSocket test client that records validated server messages. */
export class TestSocket {
  readonly messages: ServerMessage[] = [];
  private waiters: {
    predicate: (m: ServerMessage) => boolean;
    resolve: (m: ServerMessage) => void;
  }[] = [];

  private constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => {
      const text = Array.isArray(data)
        ? Buffer.concat(data).toString('utf8')
        : Buffer.from(data as ArrayBuffer).toString('utf8');
      const message = serverMessageSchema.parse(JSON.parse(text));
      this.messages.push(message);
      this.waiters = this.waiters.filter((w) => {
        if (w.predicate(message)) {
          w.resolve(message);
          return false;
        }
        return true;
      });
    });
  }

  static async connect(app: App, sessionId: string): Promise<TestSocket> {
    const address = app.server.address();
    if (!address || typeof address === 'string') throw new Error('App is not listening');
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws/sessions/${sessionId}`);
    const client = new TestSocket(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => resolve());
      socket.once('error', reject);
    });
    return client;
  }

  send(message: object): void {
    this.socket.send(JSON.stringify(message));
  }

  sendAudio(chunk: Buffer): void {
    this.socket.send(chunk);
  }

  waitFor<T extends ServerMessage['type']>(
    type: T,
    predicate: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true,
    timeoutMs = 5000,
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const match = (m: ServerMessage): m is Extract<ServerMessage, { type: T }> =>
      m.type === type && predicate(m as Extract<ServerMessage, { type: T }>);
    const existing = this.messages.find(match);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${type}`)), timeoutMs);
      this.waiters.push({
        predicate: match,
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m as Extract<ServerMessage, { type: T }>);
        },
      });
    });
  }

  types(): string[] {
    return this.messages.map((m) => m.type);
  }

  async close(): Promise<void> {
    if (this.socket.readyState === WebSocket.CLOSED) return;
    await new Promise<void>((resolve) => {
      this.socket.once('close', () => resolve());
      this.socket.close();
    });
  }
}
