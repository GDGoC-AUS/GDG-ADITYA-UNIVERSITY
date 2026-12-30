import { Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  VISITOR_COOKIE_MAX_AGE_MS,
  VISITOR_COOKIE_NAME,
  VisitorsService
} from './visitors.service';

@ApiTags('Visitors')
@Controller('visitors')
export class VisitorsController {
  private readonly cookieSecure: boolean;

  constructor(
    private readonly visitorsService: VisitorsService,
    private readonly configService: ConfigService
  ) {
    this.cookieSecure = this.configService.get<boolean>('auth.cookieSecure', false);
  }

  @Get('count')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get anonymous total unique website visitors count' })
  async getCount(@Res({ passthrough: true }) res: Response): Promise<{ totalVisitors: number }> {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const totalVisitors = await this.visitorsService.getTotalVisitors();
    return { totalVisitors };
  }

  @Post('track')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record a unique visitor using an anonymous first-party cookie' })
  async track(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ totalVisitors: number; counted: boolean }> {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    const rawCookieToken = req.cookies?.[VISITOR_COOKIE_NAME] as unknown;
    const result = await this.visitorsService.trackVisit({
      rawCookieToken,
      headers: {
        'user-agent': req.headers['user-agent'],
        purpose: typeof req.headers.purpose === 'string' ? req.headers.purpose : undefined,
        'sec-purpose':
          typeof req.headers['sec-purpose'] === 'string' ? req.headers['sec-purpose'] : undefined,
        'x-moz': typeof req.headers['x-moz'] === 'string' ? req.headers['x-moz'] : undefined
      }
    });

    if (result.newCookieToken) {
      res.cookie(VISITOR_COOKIE_NAME, result.newCookieToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: this.cookieSecure,
        path: '/',
        maxAge: VISITOR_COOKIE_MAX_AGE_MS
      });
    }

    return {
      totalVisitors: result.totalVisitors,
      counted: result.counted
    };
  }
}
