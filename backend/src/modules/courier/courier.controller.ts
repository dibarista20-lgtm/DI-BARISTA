import { Body, Controller, Get, Header, Headers, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, Public, RateLimit, Roles } from '../../common/decorators';
import { STAFF_ROLES } from '../../common/enums';
import { AuthGuard, RolesGuard } from '../../common/guards';
import { IJwtPayload } from '../../common/interfaces';
import { ParseIdPipe } from '../../common/pipes';
import { CourierService } from './courier.service';

class SendToBostaDto {
  /** Bosta district id, when staff picked the area by hand */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  districtId?: string;
}

@Controller('courier')
@UseGuards(AuthGuard, RolesGuard)
export class CourierController {
  constructor(private readonly courier: CourierService) {}

  /** Bosta calls this on every state change. Signed with the secret we sent when booking. */
  @Public()
  @RateLimit({ limit: 600, windowSeconds: 60 })
  @Post('bosta/webhook')
  @HttpCode(200)
  async bostaWebhook(@Headers('x-dibarista-signature') signature: string | undefined, @Body() body: Record<string, unknown>) {
    this.courier.verify(signature);
    return this.courier.handleWebhook(body ?? {});
  }

  /** Areas Bosta delivers to in a governorate (checkout suggestions) */
  @Public()
  @RateLimit({ limit: 120, windowSeconds: 60 })
  @Get('areas')
  @Header('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400')
  areas(@Query('governorate') governorate?: string) {
    return this.courier.areasFor(String(governorate || '').slice(0, 60));
  }

  @Get('status')
  @Roles(...STAFF_ROLES)
  status() {
    return this.courier.status();
  }

  /** Send (or re-send after fixing the area) a confirmed order to Bosta */
  @Post('orders/:id/shipment')
  @Roles(...STAFF_ROLES)
  send(@Param('id', ParseIdPipe) id: string, @Body() dto: SendToBostaDto, @CurrentUser() user: IJwtPayload) {
    return this.courier.createShipment(id, { districtId: dto.districtId, byUserId: user.sub });
  }
}
