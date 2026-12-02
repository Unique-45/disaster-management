import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { resolveSession } from './session.service.js';
import { exerciseJurisdiction, jurisdictionScope, staffRole } from './jurisdiction.service.js';
import type { AuthUser } from '../types/auth.types.js';

export type RescueTeamAvailability = 'AVAILABLE' | 'BUSY' | 'OFF_DUTY';

export type RealtimeEventType =
  | 'incident.created'
  | 'incident.updated'
  | 'assignment.created'
  | 'assignment.updated'
  | 'location.citizen'
  | 'location.rescue_team';

export interface RealtimeEnvelope {
  type: RealtimeEventType;
  timestamp: string;
  jurisdictionKey?: string | null;
  rescueTeamId?: string | null;
  payload: Record<string, unknown>;
}

class RealtimeHub extends EventEmitter {
  publish(event: Omit<RealtimeEnvelope, 'timestamp'>): void {
    const envelope: RealtimeEnvelope = {
      ...event,
      timestamp: new Date().toISOString()
    };
    this.emit('event', envelope);
  }

  resetForTests(): void {
    // Telemetry is persisted in MySQL; keep stateless event bus safe between tests.
  }
}

export const realtimeHub = new RealtimeHub();
realtimeHub.setMaxListeners(200);

export async function canDeliverRealtimeEvent(
  db: PrismaClient,
  user: AuthUser,
  event: RealtimeEnvelope
): Promise<boolean> {
  if (user.role === 'RESPONDER') {
    if (!user.rescueTeamId) return false;
    return event.rescueTeamId === user.rescueTeamId;
  }
  if (!staffRole(user)) return false;
  if (exerciseJurisdiction()) return true;

  const isLocationEvent = event.type === 'location.citizen' || event.type === 'location.rescue_team';
  const scope = await jurisdictionScope(db, user, isLocationEvent ? 'LOCATION' : 'READ');
  const allowedKeys = scope.jurisdictionKey?.in ?? [];
  if (!allowedKeys.length) return false;

  if (event.type === 'location.citizen') {
    // Citizen live location is permitted when the staff user holds any active LOCATION grant.
    return true;
  }
  return Boolean(event.jurisdictionKey && allowedKeys.includes(event.jurisdictionKey));
}

function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  if (len < 126) {
    return Buffer.concat([Buffer.from([0x80 | opcode, len]), payload]);
  }
  if (len < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x80 | opcode;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(len), 2);
  return Buffer.concat([header, payload]);
}

function rejectUpgrade(socket: Duplex, statusCode: number, statusText: string): void {
  socket.write(`HTTP/1.1 ${statusCode} ${statusText}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

export function attachRealtimeWebSocket(server: Server, prismaClient?: PrismaClient): void {
  const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

  server.on('upgrade', async (req: IncomingMessage, socket: Duplex) => {
    try {
      const requestUrl = new URL(req.url ?? '/', 'http://localhost');
      if (requestUrl.pathname !== '/api/v1/realtime/ws' && requestUrl.pathname !== '/ws') {
        rejectUpgrade(socket, 404, 'Not Found');
        return;
      }

      const key = req.headers['sec-websocket-key'];
      if (typeof key !== 'string' || !key) {
        rejectUpgrade(socket, 400, 'Bad Request');
        return;
      }

      const authHeader = req.headers.authorization;
      const bearerToken = authHeader && /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1];
      const queryToken = requestUrl.searchParams.get('token');
      const token = bearerToken ?? queryToken;
      if (!token) {
        rejectUpgrade(socket, 401, 'Unauthorized');
        return;
      }

      const db = prismaClient ?? getPrismaClient();
      const user = await resolveSession(db, token);
      if (!['ADMIN', 'OPERATOR', 'RESPONDER'].includes(user.role)) {
        rejectUpgrade(socket, 403, 'Forbidden');
        return;
      }

      const accept = createHash('sha1').update(key + WS_GUID).digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
      );

      const sendJson = (data: unknown) => {
        if (!socket.destroyed && socket.writable) {
          socket.write(encodeWsFrame(0x1, Buffer.from(JSON.stringify(data), 'utf8')));
        }
      };

      sendJson({ type: 'connected', role: user.role, timestamp: new Date().toISOString() });

      const onEvent = async (event: RealtimeEnvelope) => {
        try {
          if (await canDeliverRealtimeEvent(db, user, event)) {
            sendJson(event);
          }
        } catch {
          // Ignore transient scope check failures on background broadcast.
        }
      };

      const pingTimer = setInterval(() => {
        if (!socket.destroyed && socket.writable) {
          socket.write(encodeWsFrame(0x9, Buffer.alloc(0)));
        }
      }, 20_000);
      pingTimer.unref();

      realtimeHub.on('event', onEvent);

      socket.on('data', (chunk: Buffer) => {
        if (chunk.length >= 2) {
          const opcode = chunk[0] & 0x0f;
          if (opcode === 0x8) {
            socket.end(encodeWsFrame(0x8, Buffer.alloc(0)));
          } else if (opcode === 0x9) {
            socket.write(encodeWsFrame(0xa, Buffer.alloc(0)));
          }
        }
      });

      const cleanup = () => {
        clearInterval(pingTimer);
        realtimeHub.off('event', onEvent);
      };
      socket.on('close', cleanup);
      socket.on('error', cleanup);
    } catch {
      rejectUpgrade(socket, 401, 'Unauthorized');
    }
  });
}
