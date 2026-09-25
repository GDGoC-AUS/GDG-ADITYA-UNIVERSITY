import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreatePaymentDto {
  @IsUUID()
  @IsNotEmpty()
  registrationId!: string;

  @IsString()
  @IsOptional()
  idempotencyKey?: string;
}
