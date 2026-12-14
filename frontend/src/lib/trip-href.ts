/** The public URL of a package's detail page: `/trip/<slug>`. */
export function tripHref(slug: string): string {
  return `/trip/${slug}`;
}

/** The public enquiry form with a package preselected, so the enquiry carries its `packageId`. */
export function enquireHref(packageId: string): string {
  return `/inquiry?package=${encodeURIComponent(packageId)}`;
}
