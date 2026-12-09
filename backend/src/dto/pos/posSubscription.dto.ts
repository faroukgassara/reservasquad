import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { EDiscountType, ESubscriptionStatus } from 'src/generated/prisma/client';

import { LIST_SORTS, type ListSort } from './posInvoice.dto';
export const SUBSCRIPTION_STATES = ['running', 'expiring', 'expired'] as const;
export type SubscriptionState = (typeof SUBSCRIPTION_STATES)[number];

export class SaveSubscriptionDto {
  @ApiProperty()
  @IsUUID()
  clientId: string;

  @ApiProperty({ description: 'Product with a subscription duration' })
  @IsUUID()
  productId: string;

  @ApiProperty({ example: '2026-10-07' })
  @IsDateString()
  startDate: string;

  @ApiPropertyOptional({ example: 120, description: 'Defaults to the product price' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  discountPct?: number;

  @ApiPropertyOptional({ enum: EDiscountType, default: EDiscountType.PERCENT })
  @IsOptional()
  @IsEnum(EDiscountType)
  discountType?: EDiscountType;

  @ApiPropertyOptional({ example: 0, description: 'Fixed discount, used when discountType is AMOUNT' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class RenewSubscriptionDto {
  @ApiProperty({ example: '2026-11-07', description: 'Start of the new period' })
  @IsDateString()
  startDate: string;
}

export class FetchSubscriptionsDto {
  @ApiPropertyOptional({ enum: ESubscriptionStatus })
  @IsOptional()
  @IsEnum(ESubscriptionStatus)
  status?: ESubscriptionStatus;

  @ApiPropertyOptional({
    enum: SUBSCRIPTION_STATES,
    description: 'Active subscriptions by period: running (not ended), expiring (ends within 7 days), expired',
  })
  @IsOptional()
  @IsIn(SUBSCRIPTION_STATES)
  state?: SubscriptionState;

  @ApiPropertyOptional({
    enum: ['true'],
    description: 'Memberships in progress today (day passes excluded), the first to end first',
  })
  @IsOptional()
  @IsIn(['true'])
  current?: string;

  @ApiPropertyOptional({
    enum: ['true'],
    description: 'Memberships that have ended (day passes excluded), the latest to end first',
  })
  @IsOptional()
  @IsIn(['true'])
  ended?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ enum: ['true'], description: 'Active subscriptions with an amount still due' })
  @IsOptional()
  @IsIn(['true'])
  payable?: string;

  @ApiPropertyOptional({ description: 'Subscription number, client or product name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ example: '2026-01-01', description: 'Start date on or after this day' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Start date on or before this day' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ enum: LIST_SORTS, description: 'Newest first by default' })
  @IsOptional()
  @IsIn(LIST_SORTS)
  sort?: ListSort;
}

/** HID / QR payload from the student pass-request screen (optional `BS-PASS:` prefix). */
export class ClaimPassDto {
  @ApiProperty({ example: 'BS-PASS:a1b2c3…' })
  @IsString()
  @MinLength(16)
  @MaxLength(120)
  token!: string;
}

/** HID payload from the home membership QR (full card URL or raw cardToken UUID). */
export class CheckInCardDto {
  @ApiProperty({
    example: 'https://example.com/api/public/subscription-cards/a1b2c3d4-…',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  token!: string;
}

export class SubscriptionAnalyticsQueryDto {
  @ApiPropertyOptional({ example: '2026-01-01' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Filter by specific product/plan UUID' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ enum: ['day', 'month'], default: 'month' })
  @IsOptional()
  @IsIn(['day', 'month'])
  interval?: 'day' | 'month';
}
