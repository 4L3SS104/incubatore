import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ChatGateway } from './chat.gateway.js';

// TODO: ConversationsController/Service (lista, messaggi, allegati via GET /attachments/:id).
@Module({
  imports: [JwtModule.register({})],
  providers: [ChatGateway],
  exports: [ChatGateway],
})
export class ChatModule {}
