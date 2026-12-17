import { AttachmentRole, Prisma, PrismaClient } from '@prisma/client';
import { findAttachmentImagePaths } from '../../lib/attachment-images';

const OWNER_TYPE = 'gallery-album';

/** One album photo: its stored path, caption and photographer credit. */
export interface AlbumPhoto {
  path: string;
  caption: string | null;
  credit: string | null;
}

const galleryAlbumInclude = {
  destination: { include: { type: true } },
  package: { select: { id: true, title: true } },
} satisfies Prisma.GalleryAlbumInclude;

export interface GalleryAlbumCoreFields {
  title: string;
  description?: string | null;
  destinationId: string;
  packageId?: string | null;
  displayOrder?: number;
  isFeatured?: boolean;
  isActive?: boolean;
}

export interface GalleryAlbumSeoFields {
  slug?: string;
  metaTitle?: string | null;
  metaKeywords?: string | null;
  metaDescription?: string | null;
}

export type GalleryAlbumCreateData = GalleryAlbumCoreFields & GalleryAlbumSeoFields;
export type GalleryAlbumUpdateData = Partial<GalleryAlbumCoreFields> & GalleryAlbumSeoFields;

export class GalleryAlbumRepository {
  constructor(private prisma: PrismaClient) {}

  private async attachSeoMany<T extends { id: string }>(albums: T[]) {
    if (albums.length === 0) return [];
    const ownerIds = albums.map((album) => album.id);
    const [urlInfos, metas] = await Promise.all([
      this.prisma.urlInfo.findMany({ where: { ownerType: OWNER_TYPE, ownerId: { in: ownerIds } } }),
      this.prisma.meta.findMany({ where: { ownerType: OWNER_TYPE, ownerId: { in: ownerIds } } }),
    ]);
    const urlsByOwner = new Map(urlInfos.map((item) => [item.ownerId, item]));
    const metasByOwner = new Map(metas.map((item) => [item.ownerId, item]));
    return albums.map((album) => ({
      ...album,
      slug: urlsByOwner.get(album.id)?.urlSlug ?? null,
      meta: metasByOwner.get(album.id) ?? null,
    }));
  }

  /** Trip page slugs of the given packages, keyed by package id. */
  async findPackageSlugs(packageIds: string[]): Promise<Map<string, string>> {
    if (packageIds.length === 0) return new Map();
    const urlInfos = await this.prisma.urlInfo.findMany({ where: { ownerType: 'package', ownerId: { in: packageIds } } });
    return new Map(urlInfos.map((item) => [item.ownerId, item.urlSlug]));
  }

  private async withSeo<T extends { id: string }>(album: T) {
    return (await this.attachSeoMany([album]))[0];
  }

  async create(data: GalleryAlbumCreateData) {
    const album = await this.prisma.$transaction(async (tx) => {
      const created = await tx.galleryAlbum.create({
        data: {
          title: data.title,
          description: data.description ?? null,
          destinationId: data.destinationId,
          packageId: data.packageId ?? null,
          displayOrder: data.displayOrder ?? 0,
          isFeatured: data.isFeatured ?? false,
          isActive: data.isActive ?? true,
        },
        include: galleryAlbumInclude,
      });

      if (data.slug) {
        await tx.urlInfo.create({
          data: { ownerType: OWNER_TYPE, ownerId: created.id, urlSlug: data.slug, urlTitle: data.title },
        });
      }

      if (data.metaTitle || data.metaKeywords || data.metaDescription) {
        await tx.meta.create({
          data: {
            ownerType: OWNER_TYPE,
            ownerId: created.id,
            metaTitle: data.metaTitle ?? null,
            metaKeywords: data.metaKeywords ?? null,
            metaDescription: data.metaDescription ?? null,
          },
        });
      }

      return created;
    });

    return this.withSeo(album);
  }

  async update(id: string, data: GalleryAlbumUpdateData) {
    const album = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.galleryAlbum.update({
        where: { id },
        data: {
          title: data.title,
          description: data.description,
          destinationId: data.destinationId,
          packageId: data.packageId,
          displayOrder: data.displayOrder,
          isFeatured: data.isFeatured,
          isActive: data.isActive,
        },
        include: galleryAlbumInclude,
      });

      if (data.slug) {
        await tx.urlInfo.upsert({
          where: { ownerType_ownerId: { ownerType: OWNER_TYPE, ownerId: id } },
          create: { ownerType: OWNER_TYPE, ownerId: id, urlSlug: data.slug, urlTitle: data.title ?? updated.title },
          update: { urlSlug: data.slug, urlTitle: data.title },
        });
      }

      if (data.metaTitle !== undefined || data.metaKeywords !== undefined || data.metaDescription !== undefined) {
        await tx.meta.upsert({
          where: { ownerType_ownerId: { ownerType: OWNER_TYPE, ownerId: id } },
          create: {
            ownerType: OWNER_TYPE,
            ownerId: id,
            metaTitle: data.metaTitle ?? null,
            metaKeywords: data.metaKeywords ?? null,
            metaDescription: data.metaDescription ?? null,
          },
          update: {
            metaTitle: data.metaTitle,
            metaKeywords: data.metaKeywords,
            metaDescription: data.metaDescription,
          },
        });
      }

      return updated;
    });

    return this.withSeo(album);
  }

  async findById(id: string) {
    const album = await this.prisma.galleryAlbum.findUnique({ where: { id }, include: galleryAlbumInclude });
    return album ? this.withSeo(album) : null;
  }

  async findBySlug(slug: string, extraWhere: Prisma.GalleryAlbumWhereInput = {}) {
    const urlInfo = await this.prisma.urlInfo.findFirst({ where: { ownerType: OWNER_TYPE, urlSlug: slug } });
    if (!urlInfo) return null;
    const album = await this.prisma.galleryAlbum.findFirst({
      where: { id: urlInfo.ownerId, ...extraWhere },
      include: galleryAlbumInclude,
    });
    return album ? this.withSeo(album) : null;
  }

  async slugExists(slug: string, excludeId?: string) {
    const urlInfo = await this.prisma.urlInfo.findFirst({ where: { ownerType: OWNER_TYPE, urlSlug: slug } });
    return !!urlInfo && urlInfo.ownerId !== excludeId;
  }

  async findMany(where: Prisma.GalleryAlbumWhereInput, options?: { skip?: number; take?: number }) {
    const albums = await this.prisma.galleryAlbum.findMany({
      where,
      include: galleryAlbumInclude,
      orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }],
      ...options,
    });
    return this.attachSeoMany(albums);
  }

  async findShowcase() {
    const albums = await this.prisma.galleryAlbum.findMany({
      where: { isActive: true, deletedAt: null },
      include: galleryAlbumInclude,
      orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }],
    });
    return this.attachSeoMany(albums);
  }

  async count(where: Prisma.GalleryAlbumWhereInput) {
    return this.prisma.galleryAlbum.count({ where });
  }

  async destinationIsValid(id: string) {
    const count = await this.prisma.category.count({
      where: { id, deletedAt: null, type: { key: 'destination', deletedAt: null } },
    });
    return count === 1;
  }

  async packageIsValid(id: string) {
    const count = await this.prisma.package.count({ where: { id, deletedAt: null } });
    return count === 1;
  }

  /** Active albums linked to a package, in listing order. */
  findPackageAlbumIds(packageId: string) {
    return this.prisma.galleryAlbum.findMany({
      where: { packageId, isActive: true, deletedAt: null },
      select: { id: true },
      orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }],
    });
  }

  /** Number of active photos (GALLERY) in each album, keyed by album id. */
  async countAlbumPhotos(albumIds: string[]): Promise<Map<string, number>> {
    if (albumIds.length === 0) return new Map();
    const rows = await this.prisma.attachment.groupBy({
      by: ['ownerId'],
      where: {
        ownerType: OWNER_TYPE,
        ownerId: { in: albumIds },
        role: AttachmentRole.GALLERY,
        isActive: true,
        media: { isActive: true, deletedAt: null },
      },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [row.ownerId, row._count._all]));
  }

  findCoverImagePaths(albumIds: string[]) {
    return findAttachmentImagePaths(this.prisma, OWNER_TYPE, albumIds, [AttachmentRole.FEATURED]);
  }

  /**
   * Every album's own cover + gallery photos, grouped by album id — for
   * the homepage teaser's per-destination mosaic, which needs a
   * destination's actual photo set (one album can hold several photos),
   * not just one cover thumbnail per album like `findCoverImagePaths`.
   * Ordered [FEATURED, then GALLERY by sortOrder] per album — Postgres
   * orders a native enum column by its declared sequence, and FEATURED
   * comes before GALLERY in the AttachmentRole enum, so the cover
   * naturally leads each album's own slice of the result.
   */
  async findAlbumPhotoPaths(albumIds: string[]): Promise<Map<string, AlbumPhoto[]>> {
    if (albumIds.length === 0) return new Map();
    const attachments = await this.prisma.attachment.findMany({
      where: {
        ownerType: OWNER_TYPE,
        ownerId: { in: albumIds },
        role: { in: [AttachmentRole.FEATURED, AttachmentRole.GALLERY] },
        isActive: true,
        media: { isActive: true, deletedAt: null },
      },
      include: { media: true },
      orderBy: [{ ownerId: 'asc' }, { role: 'asc' }, { sortOrder: 'asc' }],
    });
    const byAlbum = new Map<string, AlbumPhoto[]>();
    for (const attachment of attachments) {
      const photos = byAlbum.get(attachment.ownerId) ?? [];
      // The cover is often one of the album's photos too: list it once.
      if (!photos.some((photo) => photo.path === attachment.media.fullPath)) {
        photos.push({
          path: attachment.media.fullPath,
          caption: attachment.media.caption,
          credit: attachment.shortDescription,
        });
      }
      byAlbum.set(attachment.ownerId, photos);
    }
    return byAlbum;
  }

  async findGalleryImages(albumId: string) {
    const attachments = await this.prisma.attachment.findMany({
      where: {
        ownerType: OWNER_TYPE,
        ownerId: albumId,
        role: AttachmentRole.GALLERY,
        isActive: true,
        media: { isActive: true, deletedAt: null },
      },
      include: { media: true },
      orderBy: { sortOrder: 'asc' },
    });
    return attachments.map((attachment) => ({
      id: attachment.id,
      path: attachment.media.fullPath,
      altText: attachment.media.altText,
      caption: attachment.media.caption,
      width: attachment.media.width,
      height: attachment.media.height,
    }));
  }

  /** Every active photo (GALLERY) of the albums that aren't deleted, optionally one album only. */
  async findAllPhotos(albumId?: string) {
    const albums = await this.prisma.galleryAlbum.findMany({
      where: { deletedAt: null, ...(albumId ? { id: albumId } : {}) },
      select: { id: true, title: true, packageId: true, package: { select: { title: true } } },
      orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }],
    });
    const attachments = await this.prisma.attachment.findMany({
      where: {
        ownerType: OWNER_TYPE,
        ownerId: { in: albums.map((album) => album.id) },
        role: AttachmentRole.GALLERY,
        isActive: true,
        media: { isActive: true, deletedAt: null },
      },
      include: { media: true },
      orderBy: { sortOrder: 'asc' },
    });
    return { albums, attachments };
  }

  findPhoto(attachmentId: string) {
    return this.prisma.attachment.findFirst({
      where: { id: attachmentId, ownerType: OWNER_TYPE, role: AttachmentRole.GALLERY },
      include: { media: true },
    });
  }

  updatePhotoTitle(mediaId: string, title: string) {
    return this.prisma.media.update({ where: { id: mediaId }, data: { caption: title || null, altText: title || null } });
  }

  /** The active album that holds a package's photos, if there is one. */
  findAlbumIdByPackage(packageId: string) {
    return this.prisma.galleryAlbum
      .findFirst({ where: { packageId, deletedAt: null }, select: { id: true }, orderBy: { createdAt: 'asc' } })
      .then((album) => album?.id ?? null);
  }

  findPackageBasics(packageId: string) {
    return this.prisma.package.findFirst({
      where: { id: packageId, deletedAt: null },
      select: { id: true, title: true, destinationId: true },
    });
  }

  /** Moves a photo to the end of another album. */
  async movePhoto(attachmentId: string, albumId: string) {
    const last = await this.prisma.attachment.aggregate({
      where: { ownerType: OWNER_TYPE, ownerId: albumId, role: AttachmentRole.GALLERY },
      _max: { sortOrder: true },
    });
    return this.prisma.attachment.update({
      where: { id: attachmentId },
      data: { ownerId: albumId, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
  }

  deletePhoto(attachmentId: string) {
    return this.prisma.attachment.delete({ where: { id: attachmentId } });
  }

  countActiveMedia(mediaIds: string[]) {
    return this.prisma.media.count({ where: { id: { in: mediaIds }, isActive: true, deletedAt: null } });
  }

  /** Appends the media to the album's photos, after the existing ones. */
  async addPhotos(albumId: string, mediaIds: string[]) {
    const last = await this.prisma.attachment.aggregate({
      where: { ownerType: OWNER_TYPE, ownerId: albumId, role: AttachmentRole.GALLERY },
      _max: { sortOrder: true },
    });
    const start = (last._max.sortOrder ?? -1) + 1;
    await this.prisma.$transaction([
      this.prisma.attachment.createMany({
        data: mediaIds.map((mediaId, i) => ({
          mediaId,
          ownerType: OWNER_TYPE,
          ownerId: albumId,
          role: AttachmentRole.GALLERY,
          sortOrder: start + i,
        })),
      }),
      // An uploaded photo's title is its alt text until it's given a caption.
      this.prisma.$executeRaw`UPDATE "media" SET "caption" = "altText" WHERE "id" IN (${Prisma.join(mediaIds)}) AND "caption" IS NULL`,
    ]);
  }

  async softDelete(id: string) {
    return this.prisma.galleryAlbum.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}
