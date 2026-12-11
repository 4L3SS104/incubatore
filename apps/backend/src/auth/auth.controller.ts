import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { CookieOptions, Response } from 'express';
import { AuthService } from './auth.service.js';
import { Public } from './decorators/public.decorator.js';
import { AccessTokenDto, LoginDto } from './dto/login.dto.js';

export const REFRESH_COOKIE = 'refresh_token';

/** Cookie del refresh token (ADR-005): il JavaScript della pagina non può leggerlo. */
export const refreshCookieOptions: CookieOptions = {
  httpOnly: true, // invisibile al JavaScript: un attacco XSS non può rubarlo
  secure: true, // viaggia solo su HTTPS (i browser accettano anche http://localhost)
  sameSite: 'strict', // non parte da richieste fatte da altri siti
  path: '/api/auth', // il browser lo manda solo alle rotte di auth (refresh e logout)
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 giorni, in millisecondi
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Login con email e password (RF-04)' })
  @ApiOkResponse({ type: AccessTokenDto, description: 'Access token nel body, refresh token nel cookie httpOnly' })
  @ApiBadRequestResponse({ description: 'Email non valida, password mancante o campi in più' })
  @ApiUnauthorizedResponse({ description: '`CREDENZIALI_ERRATE`' })
  @ApiForbiddenResponse({
    description: '`ACCOUNT_RIFIUTATO`, `ACCOUNT_SOSPESO` (con `reason`), `EMAIL_NON_VERIFICATA`, `ACCOUNT_IN_ATTESA`',
  })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<AccessTokenDto> {
    const user = await this.auth.validateLogin(dto.email, dto.password);
    const { accessToken, refreshToken } = await this.auth.issueTokens(user);
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions);
    return { accessToken };
  }
}
