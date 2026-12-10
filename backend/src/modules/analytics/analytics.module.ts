import { Module } from '@nestjs/common';
import { OrderModule } from '../order/order.module';
import { ProductModule } from '../product/product.module';
import { AdminService } from './admin.service';
import { AdminController, AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { CustomersService } from './customers.service';
import { VisitorsController } from './visitors.controller';
import { VisitorsService } from './visitors.service';

@Module({
  imports: [OrderModule, ProductModule],
  controllers: [AnalyticsController, AdminController, VisitorsController],
  providers: [AnalyticsService, CustomersService, AdminService, VisitorsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
