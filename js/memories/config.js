/**
 * Where Memories sends a new signature: the small serverless endpoint in
 * services/memories-endpoint (a Cloudflare Worker), which opens a pull
 * request for the owner to approve. Both values are public by design; the
 * endpoint's secrets live only in Cloudflare.
 *
 * While ENDPOINT is empty the book says, quietly, that it is not taking
 * new marks yet: visitors can still draw and preview, but nothing is sent.
 */
export const MEMORIES = {
  ENDPOINT: '',
  // Cloudflare Turnstile site key (public). Empty: no challenge is shown.
  TURNSTILE_SITE_KEY: '',
};
