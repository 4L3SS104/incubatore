import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ChatGateway } from './chat.gateway.js';
import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';

/** Chat diretta tra due persone, solo testo: API REST per leggere e inviare, WebSocket per ricevere. */
@Module({
  imports: [JwtModule.register({})],
  controllers: [ConversationsController],
  providers: [ChatGateway, ConversationsService],
  exports: [ChatGateway],
})
export class ChatModule {}
