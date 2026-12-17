import { Prisma } from '@prisma/client';
import { GalleryAlbumRepository } from './gallery-album.repository';
import {
  CreateGalleryAlbumDtoType,
  UpdateGalleryAlbumDtoType,
  GetGalleryAlbumsDtoType,
  GetGalleryPhotosDtoType,
  AddGalleryPhotosDtoType,
  UpdateGalleryPhotoDtoType,
} from './dto';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { slugify } from '../../lib/slugify';
import { revalidateFrontendTags } from '../../lib/revalidate-frontend';

const REVALIDATE_TAGS = ['gallery-albums', 'gallery'];

export class GalleryAlbumService {
  constructor(private repository: GalleryAlbumRepository) {}

  private async resolveUniqueSlug(base: string, excludeId?: string): Promise<string> {
    const baseSlug = slugify(base);
    let candidate = baseSlug;
    let suffix = 1;

    for (;;) {
      const taken = await this.repository.slugExists(candidate, excludeId);
      if (!taken) return candidate;
      suffix += 1;
      candidate = `${baseSlug}-${suffix}`;
    }
  }

  private async validateDestination(destinationId: string | undefined) {
    if (destinationId === undefined) return;
    const isValid = await this.repository.destinationIsValid(destinationId);
    if (!isValid) throw new ApiError(400, 'Destination must be a valid destination category');
  }

  private async validatePackage(packageId: string | null | undefined) {
    if (!packageId) return;
    const isValid = await this.repository.packageIsValid(packageId);
    if (!isValid) throw new ApiError(400, 'Package must be an existing package');
  }

  private async runWrite<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === 'P2003' || err.code === 'P2025')
      ) {
        throw new ApiError(400, 'The referenced destination or package does not exist');
      }
      throw err;
    }
  }

  async create(dto: CreateGalleryAlbumDtoType) {
    await this.validateDestination(dto.destinationId);
    await this.validatePackage(dto.packageId);
    const slug = await this.resolveUniqueSlug(dto.slug ?? dto.title);
    const album = await this.runWrite(() => this.repository.create({ ...dto, slug }));
    void revalidateFrontendTags([...REVALIDATE_TAGS, `gallery-album:${slug}`]);
    return album;
  }

  async findAll(dto: GetGalleryAlbumsDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const where: Prisma.GalleryAlbumWhereInput = {
      deletedAt: null,
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
      ...(dto.search ? { title: { contains: dto.search, mode: 'insensitive' } } : {}),
      ...(dto.destinationId ? { destinationId: dto.destinationId } : {}),
      // "none" lists the albums that aren't linked to any package.
      ...(dto.packageId ? { packageId: dto.packageId === 'none' ? null : dto.packageId } : {}),
    };

    const [albums, total] = await Promise.all([
      this.repository.findMany(where, { skip: pagination.skip, take: pagination.take }),
      this.repository.count(where),
    ]);
    // Cover and photo count, so the admin list shows what each album holds.
    // Photo paths list the cover first, so the first one is the cover or, without one, the first photo.
    const albumIds = albums.map((album) => album.id);
    const [photoPaths, photoCounts] = await Promise.all([
      this.repository.findAlbumPhotoPaths(albumIds),
      this.repository.countAlbumPhotos(albumIds),
    ]);
    const items = albums.map((album) => ({
      ...album,
      imageUrl: photoPaths.get(album.id)?.[0]?.path ?? null,
      photoCount: photoCounts.get(album.id) ?? 0,
    }));

    return PaginationDto.create({ items, page: pagination.page, perPage: pagination.perPage, total });
  }

  async findById(id: string) {
    const album = await this.repository.findById(id);
    if (!album || album.deletedAt) throw new ApiError(404, 'Gallery album not found');
    return album;
  }

  async findPublicBySlug(slug: string) {
    const album = await this.repository.findBySlug(slug, { isActive: true, deletedAt: null });
    if (!album) throw new ApiError(404, 'Gallery album not found');
    const [coverPaths, galleryImages] = await Promise.all([
      this.repository.findCoverImagePaths([album.id]),
      this.repository.findGalleryImages(album.id),
    ]);
    // No cover chosen: the album's first photo stands in.
    return { ...album, imageUrl: coverPaths.get(album.id) ?? galleryImages[0]?.path ?? null, galleryImages };
  }

  /** Photos of every active album linked to the package (each photo once), for its trip page. */
  async findPackagePhotos(packageId: string) {
    const albumIds = (await this.repository.findPackageAlbumIds(packageId)).map((album) => album.id);
    const photosByAlbum = await this.repository.findAlbumPhotoPaths(albumIds);
    const seen = new Set<string>();
    return albumIds
      .flatMap((id) => photosByAlbum.get(id) ?? [])
      .filter((photo) => !seen.has(photo.path) && Boolean(seen.add(photo.path)));
  }

  async findShowcase() {
    const albums = await this.repository.findShowcase();
    const albumIds = albums.map((album) => album.id);
    const packageIds = [...new Set(albums.flatMap((album) => (album.packageId ? [album.packageId] : [])))];
    const [coverPaths, photoPathsByAlbum, packageSlugs] = await Promise.all([
      this.repository.findCoverImagePaths(albumIds),
      this.repository.findAlbumPhotoPaths(albumIds),
      this.repository.findPackageSlugs(packageIds),
    ]);
    // `packageSlug` lets the website link an album's photos to its trip page.
    const albumsWithImages = albums.map((album) => ({
      ...album,
      imageUrl: coverPaths.get(album.id) ?? photoPathsByAlbum.get(album.id)?.[0]?.path ?? null,
      packageSlug: album.packageId ? (packageSlugs.get(album.packageId) ?? null) : null,
    }));

    // `images` is every album's cover + gallery photos flattened for the
    // whole destination — not one cover per album — so a destination
    // with a single, photo-rich album (the common case early on) still
    // gets a real mosaic instead of a single tile. Albums iterate in
    // their own displayOrder, so a destination with several albums gets
    // each album's photos in that same order. Each photo carries its
    // owning album's `albumSlug` (not just a bare URL) so the /gallery
    // page's photo-mosaic tiles can still link back into that album's
    // full page — the mosaic itself has no per-tile title/caption
    // (matches the design as given), so without this the album detail
    // pages would have no way to be reached from /gallery at all.
    const destinationMap = new Map<
      string,
      {
        id: string;
        title: string;
        categoryOrder: number;
        albums: typeof albumsWithImages;
        images: {
          url: string;
          albumSlug: string | null;
          packageSlug: string | null;
          caption: string | null;
          credit: string | null;
        }[];
      }
    >();
    for (const album of albumsWithImages) {
      const destination = album.destination;
      const group = destinationMap.get(destination.id) ?? {
        id: destination.id,
        title: destination.title,
        categoryOrder: destination.categoryOrder,
        albums: [],
        images: [],
      };
      group.albums.push(album);
      group.images.push(
        ...(photoPathsByAlbum.get(album.id) ?? []).map((photo) => ({
          url: photo.path,
          albumSlug: album.slug,
          packageSlug: album.packageSlug,
          caption: photo.caption,
          credit: photo.credit,
        })),
      );
      destinationMap.set(destination.id, group);
    }

    return {
      featuredAlbums: albumsWithImages.filter((album) => album.isFeatured),
      destinations: [...destinationMap.values()].sort(
        (a, b) => a.categoryOrder - b.categoryOrder || a.title.localeCompare(b.title),
      ),
    };
  }

  async update(id: string, dto: UpdateGalleryAlbumDtoType) {
    await this.findById(id);
    await this.validateDestination(dto.destinationId);
    await this.validatePackage(dto.packageId);
    const slug = dto.slug || dto.title ? await this.resolveUniqueSlug(dto.slug ?? dto.title!, id) : undefined;

    const album = await this.runWrite(() => this.repository.update(id, { ...dto, slug }));
    void revalidateFrontendTags([
      ...REVALIDATE_TAGS,
      ...[album.slug].filter((value): value is string => Boolean(value)).map((value) => `gallery-album:${value}`),
    ]);
    return album;
  }

  /** Admin photo library: every album photo with its title and album, paginated. */
  async findPhotos(dto: GetGalleryPhotosDtoType) {
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const { albums, attachments } = await this.repository.findAllPhotos(dto.albumId);
    const albumOrder = new Map(albums.map((album, i) => [album.id, i]));
    const albumTitle = new Map(albums.map((album) => [album.id, album.title]));
    const albumPackage = new Map(albums.map((album) => [album.id, album.package ? { id: album.packageId, title: album.package.title } : null]));
    const search = dto.search?.trim().toLowerCase();

    const photos = attachments
      .map((attachment) => ({
        id: attachment.id,
        mediaId: attachment.mediaId,
        path: attachment.media.fullPath,
        title: attachment.media.caption ?? attachment.media.altText ?? '',
        credit: attachment.shortDescription,
        width: attachment.media.width,
        height: attachment.media.height,
        albumId: attachment.ownerId,
        albumTitle: albumTitle.get(attachment.ownerId) ?? '',
        packageId: albumPackage.get(attachment.ownerId)?.id ?? null,
        packageTitle: albumPackage.get(attachment.ownerId)?.title ?? null,
        sortOrder: attachment.sortOrder,
      }))
      .filter((photo) => !search || `${photo.title} ${photo.albumTitle}`.toLowerCase().includes(search))
      .sort((a, b) => (albumOrder.get(a.albumId) ?? 0) - (albumOrder.get(b.albumId) ?? 0) || a.sortOrder - b.sortOrder);

    return PaginationDto.create({
      items: photos.slice(pagination.skip, pagination.skip + pagination.take),
      page: pagination.page,
      perPage: pagination.perPage,
      total: photos.length,
    });
  }

  async addPhotos(albumId: string, dto: AddGalleryPhotosDtoType) {
    await this.findById(albumId);
    const mediaIds = [...new Set(dto.mediaIds)];
    if ((await this.repository.countActiveMedia(mediaIds)) !== mediaIds.length) {
      throw new ApiError(400, 'One or more images do not exist');
    }
    await this.repository.addPhotos(albumId, mediaIds);
    for (const [mediaId, title] of Object.entries(dto.titles ?? {})) {
      if (title && mediaIds.includes(mediaId)) await this.repository.updatePhotoTitle(mediaId, title);
    }
    void revalidateFrontendTags(REVALIDATE_TAGS);
  }

  private async findPhotoOrFail(attachmentId: string) {
    const photo = await this.repository.findPhoto(attachmentId);
    if (!photo) throw new ApiError(404, 'Photo not found');
    return photo;
  }

  async updatePhoto(attachmentId: string, dto: UpdateGalleryPhotoDtoType) {
    const photo = await this.findPhotoOrFail(attachmentId);
    if (dto.title !== undefined) await this.repository.updatePhotoTitle(photo.mediaId, dto.title);
    if (dto.packageId) {
      // Each package keeps one gallery album; reuse it or create it, then move the photo there.
      let albumId = await this.repository.findAlbumIdByPackage(dto.packageId);
      if (!albumId) {
        const trip = await this.repository.findPackageBasics(dto.packageId);
        if (!trip) throw new ApiError(400, 'Package must be an existing package');
        const created = await this.create({ title: trip.title, destinationId: trip.destinationId, packageId: trip.id, isActive: true });
        albumId = created.id;
      }
      if (albumId !== photo.ownerId) await this.repository.movePhoto(attachmentId, albumId);
    }
    void revalidateFrontendTags(REVALIDATE_TAGS);
  }

  async removePhoto(attachmentId: string) {
    await this.findPhotoOrFail(attachmentId);
    await this.repository.deletePhoto(attachmentId);
    void revalidateFrontendTags(REVALIDATE_TAGS);
  }

  async remove(id: string) {
    await this.findById(id);
    await this.repository.softDelete(id);
    void revalidateFrontendTags(REVALIDATE_TAGS);
  }
}
