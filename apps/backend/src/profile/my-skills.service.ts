import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkImage, type UploadedImage } from '../storage/image-upload.js';
import { StorageService } from '../storage/storage.service.js';
import { PROFILE_LIMITS, type ProofInputDto, type SetSkillDto, type UpdateProofDto } from './dto/profile.dto.js';
import type { ProfileDto } from './dto/profile.dto.js';
import { assertSkillsInCatalog, ProfileService } from './profile.service.js';

const skillNotInProfile = () =>
  apiError(HttpStatus.NOT_FOUND, 'SKILL_NOT_IN_PROFILE', 'Questa competenza non è nel tuo profilo');
const proofNotFound = () => apiError(HttpStatus.NOT_FOUND, 'PROOF_NOT_FOUND', 'Prova non trovata');

/**
 * RF-06: le mie competenze (dal catalogo, con livello) e le loro prove (0–3: titolo, link, immagine).
 * Solo per sé stessi: ogni operazione lavora su `user.id`. Ogni risposta è il profilo aggiornato.
 */
@Injectable()
export class MySkillsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly profiles: ProfileService,
  ) {}

  /** Aggiunge una competenza del catalogo o ne cambia il livello. */
  async setSkill(user: AuthUser, skillId: string, dto: SetSkillDto): Promise<ProfileDto> {
    const existing = await this.prisma.userSkill.findUnique({
      where: { userId_skillId: { userId: user.id, skillId } },
      select: { id: true },
    });
    if (!existing) await assertSkillsInCatalog(this.prisma, [skillId]);
    await this.prisma.userSkill.upsert({
      where: { userId_skillId: { userId: user.id, skillId } },
      update: { level: dto.level },
      create: { userId: user.id, skillId, level: dto.level },
    });
    return this.profiles.profile(user.id, user);
  }

  /** Toglie la competenza e le sue prove (anche le immagini dal disco). */
  async removeSkill(user: AuthUser, skillId: string): Promise<ProfileDto> {
    const mine = await this.prisma.userSkill.findUnique({
      where: { userId_skillId: { userId: user.id, skillId } },
      select: { id: true, proofs: { select: { imagePath: true } } },
    });
    if (!mine) throw skillNotInProfile();
    await this.prisma.userSkill.delete({ where: { id: mine.id } });
    for (const p of mine.proofs) if (p.imagePath) await this.storage.remove(p.imagePath);
    return this.profiles.profile(user.id, user);
  }

  /** Nuova prova: al massimo 3 per competenza. */
  async addProof(user: AuthUser, skillId: string, dto: ProofInputDto): Promise<ProfileDto> {
    await this.prisma.$transaction(async (tx) => {
      const mine = await tx.userSkill.findUnique({
        where: { userId_skillId: { userId: user.id, skillId } },
        select: { id: true, _count: { select: { proofs: true } } },
      });
      if (!mine) throw skillNotInProfile();
      if (mine._count.proofs >= PROFILE_LIMITS.proofsPerSkill) {
        throw apiError(HttpStatus.CONFLICT, 'TOO_MANY_PROOFS', 'Al massimo 3 prove per competenza');
      }
      await tx.skillProof.create({ data: { userSkillId: mine.id, title: dto.title, url: dto.url ?? null } });
    });
    return this.profiles.profile(user.id, user);
  }

  async updateProof(user: AuthUser, proofId: string, dto: UpdateProofDto): Promise<ProfileDto> {
    await this.myProof(user.id, proofId);
    await this.prisma.skillProof.update({
      where: { id: proofId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.url !== undefined ? { url: dto.url } : {}),
      },
    });
    return this.profiles.profile(user.id, user);
  }

  async removeProof(user: AuthUser, proofId: string): Promise<ProfileDto> {
    const proof = await this.myProof(user.id, proofId);
    await this.prisma.skillProof.delete({ where: { id: proofId } });
    if (proof.imagePath) await this.storage.remove(proof.imagePath);
    return this.profiles.profile(user.id, user);
  }

  async setProofImage(user: AuthUser, proofId: string, file: UploadedImage | undefined): Promise<ProfileDto> {
    const type = checkImage(file);
    const proof = await this.myProof(user.id, proofId);
    const path = await this.storage.save('proofs', file!.buffer, type);
    try {
      await this.prisma.skillProof.update({ where: { id: proofId }, data: { imagePath: path } });
    } catch (err) {
      await this.storage.remove(path);
      throw err;
    }
    if (proof.imagePath) await this.storage.remove(proof.imagePath);
    return this.profiles.profile(user.id, user);
  }

  async removeProofImage(user: AuthUser, proofId: string): Promise<ProfileDto> {
    const proof = await this.myProof(user.id, proofId);
    if (proof.imagePath) {
      await this.prisma.skillProof.update({ where: { id: proofId }, data: { imagePath: null } });
      await this.storage.remove(proof.imagePath);
    }
    return this.profiles.profile(user.id, user);
  }

  /** Immagine di una prova per `<img>` (rotta pubblica): non se la prova o il profilo sono nascosti. */
  async proofImage(proofId: string): Promise<{ data: Buffer; mime: string }> {
    const proof = await this.prisma.skillProof.findUnique({
      where: { id: proofId },
      select: { imagePath: true, hiddenAt: true, userSkill: { select: { user: { select: { profileHiddenAt: true } } } } },
    });
    if (!proof?.imagePath || proof.hiddenAt || proof.userSkill.user.profileHiddenAt) throw proofNotFound();
    return this.profiles.readImage(proof.imagePath, proofNotFound);
  }

  private async myProof(userId: string, proofId: string) {
    const proof = await this.prisma.skillProof.findUnique({
      where: { id: proofId },
      select: { imagePath: true, userSkill: { select: { userId: true } } },
    });
    if (!proof || proof.userSkill.userId !== userId) throw proofNotFound();
    return proof;
  }
}
