import api from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type { GalleryAlbum, GalleryAlbumFormValues, GalleryPhoto } from "@/types/gallery-album";

export interface GalleryAlbumListParams {
  page?: number;
  perPage?: number;
  search?: string;
  destinationId?: string;
  /** A package id, or "none" for albums not linked to a package. */
  packageId?: string;
  isFeatured?: boolean;
  isActive?: boolean;
}

export interface GalleryPhotoListParams {
  page?: number;
  perPage?: number;
  albumId?: string;
  search?: string;
}

export const galleryAlbumService = {
  getPhotos: (params?: GalleryPhotoListParams) =>
    api.get<ApiResponse<PaginatedResponse<GalleryPhoto>>>("/gallery-albums/photos", { params }).then((r) => r.data),

  /** `titles`: optional title per media id. */
  addPhotos: (albumId: string, mediaIds: string[], titles?: Record<string, string>) =>
    api.post<ApiResponse<null>>(`/gallery-albums/${albumId}/photos`, { mediaIds, titles }).then((r) => r.data),

  updatePhoto: (id: string, data: { title?: string; packageId?: string }) =>
    api.patch<ApiResponse<null>>(`/gallery-albums/photos/${id}`, data).then((r) => r.data),

  removePhoto: (id: string) => api.delete<ApiResponse<null>>(`/gallery-albums/photos/${id}`).then((r) => r.data),

  getAll: (params?: GalleryAlbumListParams) =>
    api.get<ApiResponse<PaginatedResponse<GalleryAlbum>>>("/gallery-albums", { params }).then((r) => r.data),

  getById: (id: string) => api.get<ApiResponse<GalleryAlbum>>(`/gallery-albums/${id}`).then((r) => r.data),

  create: (data: GalleryAlbumFormValues) =>
    api.post<ApiResponse<GalleryAlbum>>("/gallery-albums", data).then((r) => r.data),

  update: (id: string, data: Partial<GalleryAlbumFormValues>) =>
    api.patch<ApiResponse<GalleryAlbum>>(`/gallery-albums/${id}`, data).then((r) => r.data),

  remove: (id: string) => api.delete<ApiResponse<null>>(`/gallery-albums/${id}`).then((r) => r.data),
};
