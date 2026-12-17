import { z } from 'zod';

export const GetGalleryPhotosDto = z.object({
  page: z.string().optional(),
  perPage: z.string().optional(),
  albumId: z.string().optional(),
  search: z.string().optional(),
});

export const AddGalleryPhotosDto = z.object({
  mediaIds: z.array(z.string().min(1)).min(1).max(100),
  // Optional title per media id, e.g. for images picked from the media library.
  titles: z.record(z.string(), z.string().trim().max(255)).optional(),
});

export const UpdateGalleryPhotoDto = z.object({
  title: z.string().trim().max(255).optional(),
  // Moves the photo to this package's gallery.
  packageId: z.string().min(1).optional(),
});

export type GetGalleryPhotosDtoType = z.infer<typeof GetGalleryPhotosDto>;
export type AddGalleryPhotosDtoType = z.infer<typeof AddGalleryPhotosDto>;
export type UpdateGalleryPhotoDtoType = z.infer<typeof UpdateGalleryPhotoDto>;
