import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module.js';
import { ApplicationsService } from './applications.service.js';
import { InvitationsService } from './invitations.service.js';
import { MembershipService } from './membership.service.js';
import { RequestExpiryService } from './request-expiry.service.js';
import { ApplicationsController, InvitationsController, RequestSummaryController } from './requests.controller.js';

/** RF-10 candidature e RF-11 inviti: stessa scadenza, stesso ingresso nel team. */
@Module({
  imports: [ProjectsModule],
  controllers: [ApplicationsController, InvitationsController, RequestSummaryController],
  providers: [ApplicationsService, InvitationsService, MembershipService, RequestExpiryService],
})
export class RequestsModule {}
