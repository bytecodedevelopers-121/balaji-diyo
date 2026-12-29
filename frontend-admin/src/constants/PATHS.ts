export const PATHS = {
  HOME: "/",
  LOGIN: "/login",
  FORBIDDEN: "/403",
  NOT_FOUND: "/404",

  DASHBOARD: "/dashboard",
  PROFILE: "/profile",
  CHANGE_PASSWORD: "/change-password",

  USERS: "/users",
  USER_CREATE: "/users/create",
  USER_DETAIL: (id: string) => `/users/${id}`,

  ROLES: "/roles",
  ROLE_CREATE: "/roles/create",
  ROLE_DETAIL: (id: string) => `/roles/${id}`,

  PAGES: "/pages",
  PAGE_CREATE: "/pages/create",
  PAGE_DETAIL: (id: string) => `/pages/${id}`,

  CATEGORY_TYPES: "/category-types",
  CATEGORIES: "/categories",
  TAGS: "/tags",

  BLOG_AUTHORS: "/blog-authors",
  BLOGS: "/blogs",
  BLOG_CREATE: "/blogs/create",
  BLOG_DETAIL: (id: string) => `/blogs/${id}`,
  BLOG_COMMENTS: "/blog-comments",

  CONTACTS: "/contacts",
  INQUIRIES: "/inquiries",
  MEDIA: "/media",

  FAQS: "/faqs",
  GROUP_FAQS: "/group-faqs",

  PLACES: "/places",
  PLACE_CREATE: "/places/create",
  PLACE_DETAIL: (id: string) => `/places/${id}`,

  GALLERY_ALBUMS: "/gallery-albums",
  GALLERY_ALBUM_CREATE: "/gallery-albums/create",
  GALLERY_ALBUM_DETAIL: (id: string) => `/gallery-albums/${id}`,

  TEAM_MEMBERS: "/team-members",
  TEAM_MEMBER_CREATE: "/team-members/create",
  TEAM_MEMBER_DETAIL: (id: string) => `/team-members/${id}`,

  COST_CATEGORIES: "/cost-categories",
  COMPANY_DOCUMENTS: "/company-documents",
  COMPANY_DOCUMENT_CREATE: "/company-documents/create",
  COMPANY_DOCUMENT_DETAIL: (id: string) => `/company-documents/${id}`,


  TESTIMONIALS: "/testimonials",
  TESTIMONIAL_CREATE: "/testimonials/create",
  TESTIMONIAL_DETAIL: (id: string) => `/testimonials/${id}`,

  TRIP_INFOS: "/trip-infos",
  DESTINATIONS: "/destinations",
  DESTINATION_DETAIL: (id: string) => `/destinations/${id}`,
  TOUR_TYPES: "/tour-types",

  PACKAGES: "/packages",
  PACKAGE_CREATE: "/packages/create",
  PACKAGE_DETAIL: (id: string) => `/packages/${id}`,
  TRIP_MAPS: "/trip-maps",
  TRIP_MAP_CREATE: "/trip-maps/create",
  TRIP_MAP_DETAIL: (id: string) => `/trip-maps/${id}`,

  BOOKINGS: "/bookings",
  CUSTOM_BOOKINGS: "/custom-bookings",
  PAYMENTS: "/payments",


  PAGE_CONTENT: "/page-content",
  PAGE_CONTENT_GROUP: (groupKey: string) => `/page-content/group/${groupKey}`,
  PAGE_CONTENT_EDIT: (pageKey: string) => `/page-content/${pageKey}`,

  GLOBAL_SETTINGS: "/global-settings",
  EMAIL_TEMPLATES: "/email-templates",
  EMAIL_TEMPLATE_EDIT: (key: string) => `/email-templates/${key}`,
  REDIRECTS: "/redirects",
  ACTIVITY_LOG: "/activity-log",

  // B2B — internal admin console
  B2B_PARTNERS: "/b2b/partners",
  B2B_PARTNER_CREATE: "/b2b/partners/new",
  B2B_PARTNER_DETAIL: (id: string) => `/b2b/partners/${id}`,
  B2B_OVERVIEW: "/b2b/overview",
  B2B_BOOKINGS: "/b2b/bookings",
  B2B_BOOKING_DETAIL: (id: string) => `/b2b/bookings/${id}`,
  B2B_DEPARTURES: "/b2b/departures",
  B2B_ALLOTMENTS: "/b2b/allotments",
  B2B_PAYMENT_PROOFS: "/b2b/payment-proofs",
  B2B_SETTLEMENTS: "/b2b/settlements",
  B2B_AUDIT_LOG: "/b2b/audit-log",

} as const;
