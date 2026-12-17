import { AttachmentField } from "@/components/media/AttachmentField";

interface TripMapTabProps {
  packageId: string;
}

/**
 * One Trip Map image per package, shown in the "Altitude Map" panel on the package's public page.
 * Upload, replace and remove all happen on the image itself; a new image replaces the old one.
 */
export function TripMapTab({ packageId }: TripMapTabProps) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">The trip map image shown on this package's public page. Only one image can be added.</p>
      <AttachmentField
        label="Trip Map Image"
        hint="Upload a route/trek map picture. Use Replace to swap it, or the × button to delete it."
        ownerType="package"
        ownerId={packageId}
        role="MAP"
        aspect="4 / 3"
      />
    </div>
  );
}
