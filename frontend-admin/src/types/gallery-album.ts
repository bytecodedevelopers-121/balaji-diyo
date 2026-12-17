export interface GalleryAlbumMeta {
  metaTitle: string | null;
  metaKeywords: string | null;
  metaDescription: string | null;
}

export interface GalleryAlbum {
  id: string;
  title: string;
  description: string | null;
  displayOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  destinationId: string;
  destination: { id: string; title: string };
  /** Trip the album belongs to; null for a general album. */
  packageId: string | null;
  package: { id: string; title: string } | null;
  /** List view only: cover image URL and number of photos in the album. */
  imageUrl?: string | null;
  photoCount?: number;
  slug: string | null;
  meta: GalleryAlbumMeta | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface GalleryAlbumFormValues {
  title: string;
  slug?: string;
  description?: string;
  destinationId: string;
  packageId?: string | null;
  displayOrder?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  metaTitle?: string;
  metaKeywords?: string;
  metaDescription?: string;
}

/** One photo in an album (admin photo library). `id` is the photo's attachment id. */
export interface GalleryPhoto {
  id: string;
  mediaId: string;
  url: string;
  title: string;
  credit: string | null;
  width: number | null;
  height: number | null;
  albumId: string;
  albumTitle: string;
  packageId: string | null;
  packageTitle: string | null;
}
