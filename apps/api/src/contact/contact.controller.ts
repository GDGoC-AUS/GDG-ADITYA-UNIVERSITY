import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { ContactService, SubmitContactDto, UpdateContactStatusDto } from './contact.service';

@ApiTags('Contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly service: ContactService) {}

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post()
  submit(@Body() dto: SubmitContactDto, @Req() req: Request) {
    return this.service.submit(dto, req.ip);
  }

  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  findAllAdmin() {
    return this.service.findAllAdmin();
  }

  @Patch('admin/:id/status')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateContactStatusDto,
    @CurrentUser('id') actorId: string
  ) {
    return this.service.updateStatus(id, dto.status, actorId);
  }
}
