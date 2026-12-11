import { Module } from '@nestjs/common';
import { OrderModule } from '../order/order.module';
import { BostaAreas } from './bosta.areas';
import { BostaClient } from './bosta.client';
import { CourierController } from './courier.controller';
import { CourierService } from './courier.service';

@Module({
  imports: [OrderModule],
  controllers: [CourierController],
  providers: [BostaClient, BostaAreas, CourierService],
})
export class CourierModule {}
