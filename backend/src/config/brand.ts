// Company details printed in every email (templates/emails/layout.pug).
// Mirrors frontend/src/design/company.ts (Kathmandu head office).
/** The website link printed in emails/invoices — left out while PUBLIC_SITE_URL is a local dev address,
 *  so customers never see "localhost:3000". Set PUBLIC_SITE_URL to the real domain in production. */
function publicSiteUrl(url: string | undefined): string {
  if (!url) return '';
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local') ? '' : url;
  } catch {
    return '';
  }
}

export const brand = {
  name: 'Balaji Diyo Tours & Travels',
  legalName: 'Balaji Diyo Pvt. Ltd.',
  motto: 'जहाँ भक्ति, वहाँ हम',
  address: 'House No. 569/27, Pipalbot, Dhumbarahi-4, Kathmandu, Nepal',
  phones: ['+977 9802856394', '+977 9801344470'],
  email: 'info@balajidiyo.com',
  siteUrl: publicSiteUrl(process.env.PUBLIC_SITE_URL),
};
