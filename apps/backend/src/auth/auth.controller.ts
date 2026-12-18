import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { apiError, ApiErrorDto } from '../common/api-error.js';
import { AuthService, type Me } from './auth.service.js';
import { CurrentUser, type AuthUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { AccessTokenDto, LoginDto } from './dto/login.dto.js';
import { MeDto } from './dto/me.dto.js';
import { RegisterDto, RegisterResponseDto } from './dto/register.dto.js';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/reset-password.dto.js';
import { ResendVerificationDto, VerifyEmailDto, VerifyEmailResponseDto } from './dto/verify-email.dto.js';
import { LoginThrottlerGuard } from './login-throttler.guard.js';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * Cookie del refresh token (ADR-005): il JavaScript della pagina non può leggerlo.
 * Senza durata: è anche il formato che serve a `clearCookie` per cancellarlo.
 */
const refreshCookieBase: CookieOptions = {
  httpOnly: true, // invisibile al JavaScript: un attacco XSS non può rubarlo
  secure: true, // viaggia solo su HTTPS (i browser accettano anche http://localhost)
  sameSite: 'strict', // non parte da richieste fatte da altri siti
  path: '/api/auth', // il browser lo manda solo alle rotte di auth (refresh e logout)
};

export const refreshCookieOptions: CookieOptions = {
  ...refreshCookieBase,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 giorni, in millisecondi
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // ─── RF-01 · Registrazione e verifica email (Russo) ───

  @Public() // serve a chi non ha ancora fatto login
  @Post('register')
  @ApiOperation({
    summary: 'Registrazione con email della scuola (RF-01)',
    description: "Crea l'account in stato IN_ATTESA e manda l'email di verifica. Serve poi l'approvazione dell'admin.",
  })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'EMAIL_DOMAIN_NOT_ALLOWED, STUDY_PATH_NOT_FOUND, PRIVACY_NOT_ACCEPTED o dati non validi' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'EMAIL_ALREADY_REGISTERED' })
  register(@Body() dto: RegisterDto): Promise<RegisterResponseDto> {
    return this.auth.register(dto);
  }

  @Public() // serve a chi non ha ancora fatto login
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verifica dell'email con il token del link (RF-01)" })
  @ApiOkResponse({ type: VerifyEmailResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'TOKEN_INVALID, TOKEN_USED o TOKEN_EXPIRED' })
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<VerifyEmailResponseDto> {
    return this.auth.verifyEmail(dto.token);
  }

  @Public() // serve a chi non ha ancora fatto login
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

  // ─── RF-04 · Login, sessioni e password (Testi) ───

  @Public()
  @UseGuards(LoginThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Login con email e password (RF-04)' })
  @ApiTooManyRequestsResponse({ description: '`TOO_MANY_ATTEMPTS`: più di 5 tentativi in un minuto' })
  @ApiOkResponse({ type: AccessTokenDto, description: 'Access token nel body, refresh token nel cookie httpOnly' })
  @ApiBadRequestResponse({ description: 'Email non valida, password mancante o campi in più' })
  @ApiUnauthorizedResponse({ type: ApiErrorDto, description: '`INVALID_CREDENTIALS`' })
  @ApiForbiddenResponse({
    description: '`ACCOUNT_REJECTED`, `ACCOUNT_SUSPENDED` (con `reason`), `EMAIL_NOT_VERIFIED`, `ACCOUNT_PENDING`',
  })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenDto> {
    const user = await this.auth.validateLogin(dto.email, dto.password);
    const { accessToken, refreshToken } = await this.auth.issueTokens(user);
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions);
    return { accessToken };
  }

  @Public() // serve proprio quando l'access token è scaduto
  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Nuovo access token dal cookie del refresh token, che viene ruotato (RF-04)' })
  @ApiOkResponse({ type: AccessTokenDto, description: 'Nuovo access token nel body, nuovo refresh token nel cookie' })
  @ApiUnauthorizedResponse({ description: '`REFRESH_TOKEN_INVALID`: cookie mancante, scaduto, revocato o riusato' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AccessTokenDto> {
    const oldToken: string | undefined = req.cookies?.[REFRESH_COOKIE];
    if (!oldToken) throw apiError(HttpStatus.UNAUTHORIZED, 'REFRESH_TOKEN_INVALID', 'Sessione scaduta: rifai il login');

    try {
      const { accessToken, refreshToken } = await this.auth.refresh(oldToken);
      res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions);
      return { accessToken };
    } catch (err) {
      // Il token non vale più: togliamolo dal browser, così non viene rimandato.
      this.clearRefreshCookie(res);
      throw err;
    }
  }

  @Public() // si deve poter uscire anche con l'access token scaduto
  @Post('logout')
  @HttpCode(204)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Logout: revoca il refresh token della sessione e cancella il cookie (RF-04)' })
  @ApiNoContentResponse({ description: 'Sempre, anche senza cookie' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    this.clearRefreshCookie(res);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Utente loggato: ruolo, stato e onboarding (RF-04)' })
  @ApiOkResponse({ type: MeDto })
  @ApiUnauthorizedResponse({ type: ApiErrorDto, description: '`UNAUTHENTICATED`' })
  me(@CurrentUser() user: AuthUser): Promise<Me> {
    return this.auth.getMe(user.id);
  }

  @Post('change-password')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cambio password: chiude le altre sessioni, questa resta aperta (RF-04)' })
  @ApiOkResponse({ type: AccessTokenDto, description: 'Nuovo access token nel body, nuovo refresh token nel cookie' })
  @ApiBadRequestResponse({ description: '`CURRENT_PASSWORD_WRONG`, oppure nuova password che non rispetta le regole (`PASSWORD_TOO_WEAK`, `PASSWORD_TOO_LONG`)' })
  @ApiUnauthorizedResponse({ type: ApiErrorDto, description: '`UNAUTHENTICATED`' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenDto> {
    const { accessToken, refreshToken } = await this.auth.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions);
    return { accessToken };
  }

  @Public() // serve proprio a chi non riesce più ad accedere
  @UseGuards(LoginThrottlerGuard)
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Password dimenticata: manda il link per reimpostarla (RF-04)',
    description:
      "Risponde sempre 204, anche se l'email non esiste o l'account non è attivo: così non si scopre quali email sono registrate. Al massimo un'email al minuto per account.",
  })
  @ApiNoContentResponse({ description: 'Richiesta accettata' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: '`TOO_MANY_ATTEMPTS`: più di 5 richieste in un minuto' })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.auth.forgotPassword(dto.email);
  }

  @Public() // chi reimposta la password non è loggato
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Nuova password con il token del link (RF-04)',
    description: 'Il token si usa una volta sola e vale 1 ora. Dopo il cambio tutte le sessioni sono chiuse: serve un nuovo login.',
  })
  @ApiNoContentResponse({ description: 'Password cambiata' })
  @ApiBadRequestResponse({
    type: ApiErrorDto,
    description: '`TOKEN_INVALID`, `TOKEN_USED`, `TOKEN_EXPIRED`, `PRIVACY_NOT_ACCEPTED`, oppure password che non rispetta le regole (`PASSWORD_TOO_WEAK`, `PASSWORD_TOO_LONG`)',
  })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.auth.resetPassword(dto.token, dto.password, dto.acceptPrivacy);
  }

  /** Il browser cancella un cookie solo se nome e path sono gli stessi con cui è stato creato. */
  private clearRefreshCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, refreshCookieBase);
  }
}
