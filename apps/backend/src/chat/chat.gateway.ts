import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { loadConfig } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string; // id utente
  role: 'STUDENTE' | 'DOCENTE' | 'ADMIN';
}

/**
 * Tempo reale della chat diretta.
 * I messaggi si inviano con l'API REST (POST /conversations/:id/messages);
 * il socket serve solo a ricevere. Ogni utente entra nella stanza `user:<id>`.
 * Autenticazione con lo stesso access token JWT dell'API (handshake.auth.token).
 */
@WebSocketGateway({
  namespace: '/chat',
  cors: { origin: loadConfig().corsOrigin, credentials: true },
})
export class ChatGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token as string | undefined;
    try {
      if (!token) throw new Error('token mancante');
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: loadConfig().jwtAccessSecret,
      });
      if (payload.role === 'ADMIN') throw new Error("l'admin non usa la chat");
      client.data.userId = payload.sub;
      await client.join(ChatGateway.room(payload.sub));
    } catch (err) {
      this.logger.debug(`Connessione rifiutata: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  /** Da chiamare dal service dei messaggi dopo il salvataggio. */
  emitToUsers(userIds: string[], event: 'message:new' | 'message:updated', payload: unknown) {
    for (const id of userIds) this.server.to(ChatGateway.room(id)).emit(event, payload);
  }

  static room(userId: string) {
    return `user:${userId}`;
  }
}
