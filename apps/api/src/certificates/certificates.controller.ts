import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { CertificatesService } from './certificates.service';
import {
  CreateCertificateTemplateDto,
  UpdateCertificateTemplateDto,
  IssueCertificatesDto,
  RevokeCertificateDto
} from './dto/certificates.dto';

@Controller()
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  // ===========================================================================
  // PUBLIC UNAUTHENTICATED VERIFICATION
  // ===========================================================================

  @Get('certificates/verify/:token')
  async verifyCertificate(@Param('token') token: string) {
    return this.certificatesService.verifyCertificateByToken(token);
  }

  // ===========================================================================
  // PARTICIPANT MY-CERTIFICATES
  // ===========================================================================

  @Get('certificates/my-certificates')
  @UseGuards(AuthGuard)
  async getMyCertificates(@CurrentUser('id') userId: string) {
    return this.certificatesService.getMyCertificates(userId);
  }

  // ===========================================================================
  // REVOCATION ENDPOINT
  // ===========================================================================

  @Post('certificates/:id/revoke')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async revokeCertificate(
    @Param('id') id: string,
    @Body() dto: RevokeCertificateDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.revokeCertificate(id, dto, userId, userRole);
  }

  // ===========================================================================
  // TEMPLATE MANAGEMENT ENDPOINTS
  // ===========================================================================

  @Get('events/:eventId/certificates/templates')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async getTemplates(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.getTemplates(eventId, userId, userRole);
  }

  @Post('events/:eventId/certificates/templates')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async createTemplate(
    @Param('eventId') eventId: string,
    @Body() dto: CreateCertificateTemplateDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.createTemplate(eventId, dto, userId, userRole);
  }

  @Patch('events/:eventId/certificates/templates/:templateId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async updateTemplate(
    @Param('eventId') eventId: string,
    @Param('templateId') templateId: string,
    @Body() dto: UpdateCertificateTemplateDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.updateTemplate(eventId, templateId, dto, userId, userRole);
  }

  @Delete('events/:eventId/certificates/templates/:templateId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async deleteTemplate(
    @Param('eventId') eventId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.deleteTemplate(eventId, templateId, userId, userRole);
  }

  // ===========================================================================
  // CERTIFICATE ISSUANCE & EVENT CERTIFICATES LIST
  // ===========================================================================

  @Post('events/:eventId/certificates/issue')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  async issueCertificates(
    @Param('eventId') eventId: string,
    @Body() dto: IssueCertificatesDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.issueCertificates(eventId, dto, userId, userRole);
  }

  @Get('events/:eventId/certificates')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.PARTICIPANT)
  async getEventCertificates(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.certificatesService.getEventCertificates(eventId, userId, userRole);
  }
}
