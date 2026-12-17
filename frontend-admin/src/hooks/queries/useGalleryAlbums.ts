import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import {
  galleryAlbumService,
  type GalleryAlbumListParams,
  type GalleryPhotoListParams,
} from "@/services/gallery-album.service";
import type { GalleryAlbumFormValues } from "@/types/gallery-album";
import { useSafeMutation } from "@/hooks/useSafeMutation";

export const useGalleryAlbums = (params?: GalleryAlbumListParams) =>
  useQuery({
    queryKey: queryKeys.galleryAlbums.list(params),
    queryFn: () => galleryAlbumService.getAll(params),
  });

export const useGalleryAlbum = (id: string) =>
  useQuery({
    queryKey: queryKeys.galleryAlbums.detail(id),
    queryFn: () => galleryAlbumService.getById(id),
    enabled: !!id,
  });

export const useCreateGalleryAlbum = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: galleryAlbumService.create,
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.all }),
  });
};

export const useUpdateGalleryAlbum = (id: string) => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (data: Partial<GalleryAlbumFormValues>) =>
      galleryAlbumService.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.all });
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.detail(id) });
    },
  });
};

export const useDeleteGalleryAlbum = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (id: string) => galleryAlbumService.remove(id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.all }),
  });
};

// ── Photos (all albums) ─────────────────────────────────────────────────────
// Keys sit under galleryAlbums.all, so any album change refreshes the photos too.

export const useGalleryPhotos = (params?: GalleryPhotoListParams) =>
  useQuery({
    queryKey: [...queryKeys.galleryAlbums.all, "photos", params] as const,
    queryFn: () => galleryAlbumService.getPhotos(params),
  });

export const useAddGalleryPhotos = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({
      albumId,
      mediaIds,
      titles,
    }: {
      albumId: string;
      mediaIds: string[];
      titles?: Record<string, string>;
    }) => galleryAlbumService.addPhotos(albumId, mediaIds, titles),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.all }),
  });
};

export const useUpdateGalleryPhoto = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: ({ id, ...data }: { id: string; title?: string; packageId?: string }) =>
      galleryAlbumService.updatePhoto(id, data),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.all }),
  });
};

export const useDeleteGalleryPhoto = () => {
  const qc = useQueryClient();
  return useSafeMutation({
    mutationFn: (id: string) => galleryAlbumService.removePhoto(id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: queryKeys.galleryAlbums.all }),
  });
};
