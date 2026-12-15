import { Module } from '@nestjs/common';
import { MySkillsService } from './my-skills.service.js';
import { MeController, ProfileMediaController, UsersController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

/** RF-06 profilo e competenze, RF-07 disponibilità. */
@Module({
  controllers: [UsersController, ProfileMediaController, MeController],
  providers: [ProfileService, MySkillsService],
  exports: [ProfileService],
})
export class ProfileModule {}
