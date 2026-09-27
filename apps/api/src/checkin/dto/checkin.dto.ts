import { IsOptional, IsString, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class ValidateTicketDto {
  @IsString()
  @IsOptional()
  qrToken?: string;

  @IsString()
  @IsOptional()
  ticketNumber?: string;
}

export class ScanTicketDto {
  @IsString()
  @IsOptional()
  qrToken?: string;

  @IsString()
  @IsOptional()
  ticketNumber?: string;

  @IsString()
  @IsOptional()
  deviceInfo?: string;

  @IsString()
  @IsOptional()
  sessionInfo?: string;
}

export class ManualCheckinDto {
  @IsString()
  @IsOptional()
  ticketId?: string;

  @IsString()
  @IsOptional()
  registrationId?: string;

  @IsString()
  @IsOptional()
  ticketNumber?: string;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsOptional()
  deviceInfo?: string;

  @IsString()
  @IsOptional()
  sessionInfo?: string;
}

export enum AttendeeCheckInFilterStatus {
  ALL = 'ALL',
  CHECKED_IN = 'CHECKED_IN',
  PENDING = 'PENDING',
  CANCELLED = 'CANCELLED'
}

export class AttendeeQueryDto {
  @IsString()
  @IsOptional()
  search?: string;

  @IsEnum(AttendeeCheckInFilterStatus)
  @IsOptional()
  status?: AttendeeCheckInFilterStatus;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number = 50;
}
