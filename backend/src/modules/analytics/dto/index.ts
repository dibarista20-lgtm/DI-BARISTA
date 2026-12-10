import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class RangeQueryDto {
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsIn(['auto', 'day', 'week', 'month'])
  granularity?: 'auto' | 'day' | 'week' | 'month';

  @IsOptional()
  @IsIn(['revenue', 'sold', 'conversion', 'views', 'returns'])
  sortBy?: 'revenue' | 'sold' | 'conversion' | 'views' | 'returns';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class CustomersQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class ExportQueryDto {
  @IsIn(['orders', 'products', 'customers'])
  type: 'orders' | 'products' | 'customers';

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;
}

export class AuditQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  entity?: string;
}

const VISIT_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** POST /analytics/visit: one storefront page view, sent by the browser. */
export class TrackVisitDto {
  /** Random id the browser keeps (one per device/browser). */
  @IsString()
  @Matches(VISIT_ID)
  visitorId!: string;

  /** Random id for this tab's visit. */
  @IsString()
  @Matches(VISIT_ID)
  sessionId!: string;

  /** Page path without the language prefix, e.g. /products/ethiopia. */
  @IsString()
  @MaxLength(300)
  @Matches(/^\//)
  path!: string;

  /** Where the visit came from (document.referrer of its first page). */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  referrer?: string;

  /** utm_source, or "facebook"/"google"/"tiktok" from a click id in the first URL. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  utm?: string;
}
