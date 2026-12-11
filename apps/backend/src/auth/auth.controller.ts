import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../common/api-error.js';
import { AuthService } from './auth.service.js';
import { RegisterDto, RegisterResponseDto } from './dto/register.dto.js';
import { ResendVerificationDto, VerifyEmailDto, VerifyEmailResponseDto } from './dto/verify-email.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @ApiOperation({
    summary: 'Registrazione con email della scuola (RF-01)',
    description: "Crea l'account in stato IN_ATTESA e manda l'email di verifica. Serve poi l'approvazione dell'admin.",
  })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'EMAIL_DOMAIN_NOT_ALLOWED, STUDY_PATH_NOT_FOUND o dati non validi' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'EMAIL_ALREADY_REGISTERED' })
  register(@Body() dto: RegisterDto): Promise<RegisterResponseDto> {
    return this.auth.register(dto);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verifica dell'email con il token del link (RF-01)" })
  @ApiOkResponse({ type: VerifyEmailResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'TOKEN_INVALID, TOKEN_USED o TOKEN_EXPIRED' })
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<VerifyEmailResponseDto> {
    return this.auth.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Nuovo invio dell'email di verifica (RF-01)",
    description: "Risponde sempre 204, anche se l'email non esiste o è già verificata. Al massimo un invio al minuto.",
  })
  @ApiNoContentResponse({ description: "Richiesta accettata" })
  async resendVerification(@Body() dto: ResendVerificationDto): Promise<void> {
    await this.auth.resendVerification(dto.email);
  }
}
