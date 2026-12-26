import { IsOptional, IsDateString, IsString, IsIn } from 'class-validator';

export class AnalyticsQueryDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class AnalyticsExportDto extends AnalyticsQueryDto {
  @IsOptional()
  @IsString()
  @IsIn(['json', 'csv', 'pdf'], { message: 'format must be one of: json, csv, pdf' })
  format?: string;
}
