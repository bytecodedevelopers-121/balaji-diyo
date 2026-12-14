/**
 * What every trip page's "Add-ons & Options" box says until an admin edits it
 * (Admin → Page Content → Trip Pages). `{trip}` is replaced by the package name.
 * Keep in step with TRIP_COPY in frontend-admin/src/constants/pageContent.ts.
 */
export interface TripPageContent {
  addons: { title: string; body: string };
}

export const TRIP_DEFAULTS: TripPageContent = {
  addons: {
    title: "{trip} Options: How would you like to experience the {trip}?",
    body: [
      "<p><strong>Are you a solo traveller joining a group trek and want to have a private room?</strong></p>",
      "<ul><li>A solo traveller will be paired with another traveller when joining the group trek. We guarantee a single room in Kathmandu and most of the accommodation during the trek. Please select ‘Single room’ at checkout time if you want to have a private room.</li></ul>",
      "<p><strong>Small Group Trek:</strong> We have fixed dates to join the <strong>small group trek</strong>. The group size ranges from 1 to 12 pax. Please select a date and book on your preferred date.</p>",
      "<p><strong>Solo Private Trek:</strong> We organize a <strong>solo private trek</strong>, available on any date of the year. You can choose any of the fixed dates or check availability if the given date is not suitable for you. Additional costs apply to do a solo trek. Please select the Solo Private Trek option at checkout if you prefer this option.</p>",
      "<p><strong>Private Trek:</strong> If you are two or more and want to do a <strong>private trek</strong>, an additional fee applies. Please tick to make it private at checkout time, or check availability. This type of trip is available on any date of the year.</p>",
    ].join(""),
  },
};

/** Puts the package name in place of every `{trip}`. */
export const withTripName = (text: string, tripTitle: string) => text.replaceAll("{trip}", tripTitle);
