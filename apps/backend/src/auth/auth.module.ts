import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { loginThrottlerOptions } from './login-throttler.guard.js';
import { RolesGuard } from './roles.guard.js';

@Module({
  // I segreti si passano a ogni firma/verifica (da APP_CONFIG), quindi qui nessuna opzione.
  // MailService (registrazione, RF-01) arriva da MailModule, che è globale.
  imports: [JwtModule.register({}), ThrottlerModule.forRoot([loginThrottlerOptions])],
  controllers: [AuthController],
  providers: [
    AuthService,
    // Guard globali, in quest'ordine: prima "chi sei?" (401), poi "cosa puoi fare?" (403).
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
