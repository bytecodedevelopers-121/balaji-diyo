import { Request, Response } from 'express';
import { GalleryAlbumService } from './gallery-album.service';
import {
  CreateGalleryAlbumDto,
  UpdateGalleryAlbumDto,
  GetGalleryAlbumsDto,
  GetGalleryPhotosDto,
  AddGalleryPhotosDto,
  UpdateGalleryPhotoDto,
} from './dto';
import { SuccessResponseDto } from '../../common/dto/success-response.dto';
import { toAbsolutePublicFileUrl, withAbsoluteImageField } from '../../lib/media';

export class GalleryAlbumController {
  constructor(private service: GalleryAlbumService) {}

  create = async (req: Request, res: Response) => {
    const dto = CreateGalleryAlbumDto.parse(req.body);
    const result = await this.service.create(dto);

    SuccessResponseDto.created(res, { message: 'Gallery album created successfully', data: result, req });
  };

  findAll = async (req: Request, res: Response) => {
    const dto = GetGalleryAlbumsDto.parse(req.query);
    const result = await this.service.findAll(dto);
    const items = result.items.map((item) => withAbsoluteImageField(req, item, 'imageUrl'));

    SuccessResponseDto.send(res, { message: 'Gallery albums retrieved successfully', data: { ...result, items }, req });
  };

  findById = async (req: Request, res: Response) => {
    const result = await this.service.findById(req.params.id as string);

    SuccessResponseDto.send(res, { message: 'Gallery album retrieved successfully', data: result, req });
  };

  findPublicBySlug = async (req: Request, res: Response) => {
    const result = await this.service.findPublicBySlug(req.params.slug as string);
    const withCoverImage = withAbsoluteImageField(req, result, 'imageUrl');

    SuccessResponseDto.send(res, {
      message: 'Gallery album retrieved successfully',
      data: {
        ...withCoverImage,
        galleryImages: result.galleryImages.map(({ path, ...image }) => ({
          ...image,
          url: toAbsolutePublicFileUrl(req, path),
        })),
      },
      req,
    });
  };

  findPhotos = async (req: Request, res: Response) => {
    const dto = GetGalleryPhotosDto.parse(req.query);
    const result = await this.service.findPhotos(dto);
    const items = result.items.map(({ path, ...photo }) => ({ ...photo, url: toAbsolutePublicFileUrl(req, path) }));

    SuccessResponseDto.send(res, { message: 'Gallery photos retrieved successfully', data: { ...result, items }, req });
  };

  addPhotos = async (req: Request, res: Response) => {
    const dto = AddGalleryPhotosDto.parse(req.body);
    await this.service.addPhotos(req.params.id as string, dto);

    SuccessResponseDto.created(res, { message: 'Photos added successfully', data: null, req });
  };

  updatePhoto = async (req: Request, res: Response) => {
    const dto = UpdateGalleryPhotoDto.parse(req.body);
    await this.service.updatePhoto(req.params.attachmentId as string, dto);

    SuccessResponseDto.send(res, { message: 'Photo updated successfully', data: null, req });
  };

  removePhoto = async (req: Request, res: Response) => {
    await this.service.removePhoto(req.params.attachmentId as string);

    SuccessResponseDto.send(res, { message: 'Photo deleted successfully', data: null, req });
  };

  findPackagePhotos = async (req: Request, res: Response) => {
    const photos = await this.service.findPackagePhotos(req.params.packageId as string);

    SuccessResponseDto.send(res, {
      message: 'Package gallery photos retrieved successfully',
      data: photos.map(({ path, ...photo }) => ({ ...photo, url: toAbsolutePublicFileUrl(req, path) })),
      req,
    });
  };

  findShowcase = async (req: Request, res: Response) => {
    const result = await this.service.findShowcase();
    const withImage = <T extends { imageUrl: string | null }>(item: T) =>
      withAbsoluteImageField(req, item, 'imageUrl');

    SuccessResponseDto.send(res, {
      message: 'Gallery showcase retrieved successfully',
      data: {
        featuredAlbums: result.featuredAlbums.map(withImage),
        destinations: result.destinations.map((destination) => ({
          ...destination,
          albums: destination.albums.map(withImage),
          images: destination.images.map((image) => ({
            ...image,
            url: toAbsolutePublicFileUrl(req, image.url),
          })),
        })),
      },
      req,
    });
  };

  update = async (req: Request, res: Response) => {
    const dto = UpdateGalleryAlbumDto.parse(req.body);
    const result = await this.service.update(req.params.id as string, dto);

    SuccessResponseDto.send(res, { message: 'Gallery album updated successfully', data: result, req });
  };

  remove = async (req: Request, res: Response) => {
    await this.service.remove(req.params.id as string);

    SuccessResponseDto.send(res, { message: 'Gallery album deleted successfully', req });
  };
}
