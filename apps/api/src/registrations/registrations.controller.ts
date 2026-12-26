import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
  Query,
  UseGuards,
  Header,
  Res
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RegistrationStatus } from '@prisma/client';
import { Response } from 'express';
import { RegistrationsService } from './registrations.service';
import { RegistrationFormsService } from './registration-forms.service';
import {
  CancelPublicRegistrationDto,
  PublicRegistrationDto,
  PublicRegistrationsService
} from './public-registrations.service';
import { CreateRegistrationDto, FinalizeRegistrationFileDto } from './dto/create-registration.dto';
import { CreateRegistrationFormDto, UpdateRegistrationFormDto } from './dto/registration-form.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { StorageService } from '../storage/storage.service';
import { AuthUser } from '../auth/auth.service';

@Controller('registrations')
export class RegistrationsController {
  constructor(
    private readonly registrationsService: RegistrationsService,
    private readonly registrationFormsService: RegistrationFormsService,
    private readonly publicRegistrationsService: PublicRegistrationsService,
    private readonly storageService: StorageService
  ) {}

  /**
   * Free guest student registration (no account required).
   */
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('public')
  registerPublic(@Body() dto: PublicRegistrationDto) {
    return this.publicRegistrationsService.register(dto);
  }

  /**
   * Self-service guest cancellation using registration number + cancellation token.
   */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('public/cancel')
  cancelPublic(@Body() dto: CancelPublicRegistrationDto) {
    return this.publicRegistrationsService.cancelPublic(dto);
  }

  /**
   * Admin cross-event registration search & filter.
   */
  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  findAllAdmin(
    @Query('eventId') eventId?: string,
    @Query('search') search?: string,
    @Query('status') status?: RegistrationStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.publicRegistrationsService.findAllAdmin({
      eventId,
      search,
      status,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined
    });
  }

  @Get('admin/export')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="gdg-registrations.csv"')
  async exportAllAdmin(@Query('eventId') eventId: string | undefined, @Res() res: Response) {
    const csv = await this.publicRegistrationsService.exportAdminCsv(eventId);
    res.send(csv);
  }

  @Patch(':id/checkin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  toggleCheckIn(
    @Param('id') id: string,
    @Body('checkedIn') checkedIn: boolean,
    @CurrentUser('id') actorId: string
  ) {
    return this.publicRegistrationsService.toggleCheckIn(id, Boolean(checkedIn), actorId);
  }

  /**
   * Create registration (authenticated participants)
   */
  @Post()
  @UseGuards(AuthGuard)
  create(@Body() createRegistrationDto: CreateRegistrationDto, @CurrentUser() user: AuthUser) {
    return this.registrationsService.create(createRegistrationDto, user.id);
  }

  @Post(':id/files/upload-url')
  @UseGuards(AuthGuard)
  async createFileUploadUrl(
    @Param('id') registrationId: string,
    @Body() body: { fieldId: string; name: string; type: string; size: number },
    @CurrentUser() user: AuthUser
  ) {
    await this.registrationsService.assertCanUploadFile(registrationId, body.fieldId, user.id);
    return this.storageService.createRegistrationUpload(registrationId, body.fieldId, body);
  }

  @Post(':id/files')
  @UseGuards(AuthGuard)
  finalizeFile(
    @Param('id') registrationId: string,
    @Body() dto: FinalizeRegistrationFileDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.registrationsService.finalizeFile(registrationId, dto, user.id);
  }

  /**
   * Get user's registrations
   */
  @Get('my-registrations')
  @UseGuards(AuthGuard)
  findMyRegistrations(@CurrentUser() user: AuthUser) {
    return this.registrationsService.findByUser(user.id);
  }

  /**
   * Get registrations for an event (management)
   */
  @Get('event/:eventId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  findByEvent(@Param('eventId') eventId: string, @CurrentUser() user: AuthUser) {
    return this.registrationsService.findByEvent(eventId, user.id, user.role);
  }

  /**
   * Export registrations as CSV
   */
  @Get('event/:eventId/export')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="registrations.csv"')
  async exportRegistrations(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response
  ) {
    const csv = await this.registrationsService.exportRegistrations(eventId, user.id, user.role);
    res.send(csv);
  }

  @Get('event/:eventId/export/:format')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async exportDocument(
    @Param('eventId') eventId: string,
    @Param('format') format: 'xlsx' | 'pdf',
    @CurrentUser() user: AuthUser,
    @Res() res: Response
  ) {
    if (format !== 'xlsx' && format !== 'pdf') throw new Error('Unsupported export format');
    const document = await this.registrationsService.exportDocument(
      eventId,
      user.id,
      user.role,
      format
    );
    res.setHeader(
      'Content-Type',
      format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf'
    );
    res.setHeader('Content-Disposition', `attachment; filename="registrations.${format}"`);
    res.send(document);
  }

  /**
   * Get single registration details
   */
  @Get(':id')
  @UseGuards(AuthGuard)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.registrationsService.findOne(id, user.id, user.role);
  }

  /**
   * Cancel registration
   */
  @Patch(':id/cancel')
  @UseGuards(AuthGuard)
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.registrationsService.cancel(id, user.id, user.role);
  }

  /**
   * Create registration form (management)
   */
  @Post('forms')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  createForm(@Body() createFormDto: CreateRegistrationFormDto, @CurrentUser() user: AuthUser) {
    return this.registrationFormsService.create(createFormDto, user.id, user.role);
  }

  /**
   * Get registration form for event (public)
   */
  @Get('forms/event/:eventId')
  getForm(@Param('eventId') eventId: string) {
    return this.registrationFormsService.findByEventId(eventId);
  }

  /**
   * Update registration form (management)
   */
  @Patch('forms/event/:eventId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  updateForm(
    @Param('eventId') eventId: string,
    @Body() updateFormDto: UpdateRegistrationFormDto,
    @CurrentUser() user: AuthUser
  ) {
    return this.registrationFormsService.update(eventId, updateFormDto, user.id, user.role);
  }

  /**
   * Delete registration form (management)
   */
  @Delete('forms/event/:eventId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  removeForm(@Param('eventId') eventId: string, @CurrentUser() user: AuthUser) {
    return this.registrationFormsService.remove(eventId, user.id, user.role);
  }
}
