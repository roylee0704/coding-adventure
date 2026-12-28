import { DurableObject } from 'cloudflare:workers';
import { CLOSED, finish, join, leave, newRoom, start, view } from '../race.mjs';

const PAGES = /^(https:\/\/roylee0704\.github\.io|http:\/\/(localhost|127\.0\.0\.1):\d+)$/;
const EMPTY_FOR = 10 * 60 * 1000; // How long an empty room waits for its players.
const SILENT_FOR = 2 * 60 * 1000; // The page pings every 30 seconds, so this one has gone.

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    if (!PAGES.test(origin)) return new Response('Forbidden', { status: 403 });
    const { pathname } = new URL(request.url);
    if (request.method === 'POST' && pathname === '/rooms') {
      const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
      for (let tries = 0; tries < 20; tries++) {
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
        if (await env.ROOMS.getByName(code).open()) return Response.json({ code }, { headers });
      }
      return new Response('No free room', { status: 503, headers });
    }
    const code = pathname.match(/^\/rooms\/(\d{4})$/)?.[1];
    if (code && request.headers.get('Upgrade') === 'websocket') return env.ROOMS.getByName(code).fetch(request);
    return new Response('Not found', { status: 404 });
  },
};

// One room of friends. It sleeps between messages, so the room is in storage, and what belongs to a
// connection (the player's id and progress) is attached to its socket.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = ctx.storage.kv.get('room');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // Claims this room's number. Returns false when friends are already using it.
  async open() {
    if (this.room) return false;
    this.room = newRoom();
    this.ctx.storage.kv.put('room', this.room);
    await this.ctx.storage.setAlarm(Date.now() + EMPTY_FOR);
    return true;
  }

  async fetch(request) {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') ?? '';
    if (!/^[\w-]{16,64}$/.test(id)) return new Response('Bad id', { status: 400 });
    const [client, server] = Object.values(new WebSocketPair());
    const refusal = !this.room
      ? CLOSED.missing
      : !join(this.room, id, searchParams.get('animal'), [...this.progress().keys()]) && CLOSED.full;
    if (refusal) {
      server.accept();
      server.close(refusal);
    } else {
      for (const old of this.sockets()) {
        if (old.deserializeAttachment().id === id) old.close(CLOSED.replaced);
      }
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ id, round: 0, progress: 0 });
      await this.ctx.storage.setAlarm(Date.now() + EMPTY_FOR);
      this.save();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, text) {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (!this.room || !message || text.length > 200) return;
    const mine = socket.deserializeAttachment();
    const { type, round } = message;
    if (type === 'progress' && round === this.room.round && message.progress >= 0 && message.progress <= 1) {
      socket.serializeAttachment({ id: mine.id, round, progress: Number(message.progress) });
      this.tell();
    }
    if (type === 'start' && start(this.room, mine.id, message.game, [...this.progress().keys()])) this.save();
    if (type === 'finish' && finish(this.room, mine.id, round, message.answer)) this.save();
    if (type === 'leave') {
      leave(this.room, mine.id);
      socket.close(1000);
      this.save(socket);
    }
  }

  async webSocketClose(socket) {
    if (!this.room) return;
    this.tell(socket);
    await this.ctx.storage.setAlarm(Date.now() + EMPTY_FOR);
  }

  webSocketError(socket) {
    return this.webSocketClose(socket);
  }

  // Forgets an empty room. Otherwise hangs up on players who went silent, who can still come back.
  async alarm() {
    const sockets = this.sockets();
    if (!sockets.length) {
      this.room = undefined;
      await this.ctx.storage.deleteAll();
      return;
    }
    const now = Date.now();
    for (const socket of sockets) {
      const heard = this.ctx.getWebSocketAutoResponseTimestamp(socket);
      if (!heard || now - heard > SILENT_FOR) socket.close(1001);
    }
    this.tell();
    await this.ctx.storage.setAlarm(now + EMPTY_FOR);
  }

  sockets(gone) {
    return this.ctx.getWebSockets().filter((socket) => socket !== gone && socket.readyState === WebSocket.OPEN);
  }

  progress(gone) {
    return new Map(
      this.sockets(gone).map((socket) => {
        const { id, round, progress } = socket.deserializeAttachment();
        return [id, round === this.room.round ? progress : 0];
      }),
    );
  }

  save(gone) {
    this.ctx.storage.kv.put('room', this.room);
    this.tell(gone);
  }

  tell(gone) {
    const progress = this.progress(gone);
    for (const socket of this.sockets(gone)) {
      socket.send(JSON.stringify(view(this.room, socket.deserializeAttachment().id, progress)));
    }
  }
}
