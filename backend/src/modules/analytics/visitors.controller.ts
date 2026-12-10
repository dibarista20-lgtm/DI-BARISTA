import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Public, RateLimit, Roles } from '../../common/decorators';
import { STAFF_ROLES } from '../../common/enums';
import { AuthGuard, RolesGuard } from '../../common/guards';
import { RangeQueryDto, TrackVisitDto } from './dto';
import { VisitorsService } from './visitors.service';

const header = (req: Request, name: string) => {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
};

@Controller()
@UseGuards(AuthGuard, RolesGuard)
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  /** The storefront reports each page a visitor opens (through its own server, which forwards the browser's user agent). */
  @Public()
  @Post('analytics/visit')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 300, windowSeconds: 3600 })
  track(@Body() dto: TrackVisitDto, @Req() req: Request & { user?: { sub?: string; id?: string; role?: string } }): { received: true } {
    const country = header(req, 'cf-ipcountry') ?? header(req, 'x-country-code') ?? header(req, 'x-vercel-ip-country');
    const role = req.user?.role;
    this.visitors.track(dto, {
      userAgent: header(req, 'x-visitor-ua') ?? header(req, 'user-agent'),
      userId: req.user?.sub ?? req.user?.id,
      isStaff: header(req, 'x-visitor-staff') === '1' || (!!role && (STAFF_ROLES as readonly string[]).includes(role)),
      country: country && /^[A-Z]{2}$/i.test(country) ? country.toUpperCase() : undefined,
    });
    return { received: true };
  }

  /** Dashboard → Visitors. */
  @Get('admin/analytics/visitors')
  @Roles(...STAFF_ROLES)
  summary(@Query() range: RangeQueryDto) {
    return this.visitors.summary(range);
  }
}
