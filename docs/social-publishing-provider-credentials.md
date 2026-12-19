# Social publishing provider credentials

`apps/app` uses each provider's API from server-side code. TikTok, Instagram and Facebook can also use
Buffer's API. Keep credentials on the server and use fixed provider endpoints.
Do not add configurable bridge URLs, webhook relays or browser automation.

Open **Postavke → Integracije** to add or edit an account. Each platform has
its own destination fields, examples and provider links. Gredice suggests an
account key from the display name. Match it to the server configuration before
saving the account. The key is fixed after creation. The optional internal
reference and external ID are record labels only.

**Provjeri postavke poslužitelja** checks the enabled flag, credentials and
permitted destinations without saving or publishing. It flags shared credentials
and TikTok Direct Post's self-only mode. Buffer checks channel connectivity.
For direct Meta accounts, the server checks the default destination or the
first permitted destination if no default was entered. These checks do not
upload media, schedule posts or publish content.

The forms live in `apps/app/app/admin/settings/integrations/social`. Maintain
the Croatian guidance in `apps/app/src/social/providers/setupGuide.ts`, the
credential alternatives in `setupAccess.ts` and the input formats in
`setupDestinations.ts` alongside changes to publishing adapters.

## Env naming

Every provider uses this base pattern:

- `SOCIAL_PROVIDER_<PROVIDER>_ENABLED`
- `SOCIAL_PROVIDER_<PROVIDER>_DEFAULT_DESTINATION`
- `SOCIAL_PROVIDER_<PROVIDER>_ALLOWED_DESTINATIONS`

For multiple managed accounts, insert the account key before the final field:

```text
SOCIAL_PROVIDER_INSTAGRAM_BRAND_MAIN_ENABLED=true
SOCIAL_PROVIDER_INSTAGRAM_BRAND_MAIN_ACCESS_TOKEN
SOCIAL_PROVIDER_LINKEDIN_FIELD_OPS_ACCESS_TOKEN
```

The generic lookup first tries the account-specific key, then falls back to the
provider-level key. Keep `ALLOWED_DESTINATIONS` narrow.

## Direct provider requirements

| Provider | Direct mechanism | Required primary env |
| --- | --- | --- |
| Reddit | OAuth submit API | `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`, `USER_AGENT` or `ACCESS_TOKEN` |
| Instagram | Meta Graph media container and `media_publish` | `ACCESS_TOKEN`, optional `GRAPH_VERSION` |
| Facebook | Meta Page feed/photos/videos APIs | `ACCESS_TOKEN`, optional `GRAPH_VERSION` |
| Google Business | Business Profile `localPosts.create` | `ACCESS_TOKEN` or OAuth refresh credentials |
| X | X API v2 posts and media upload | `ACCESS_TOKEN` |
| TikTok | Content Posting API Direct Post | `ACCESS_TOKEN`, `PRIVACY_LEVEL` |
| Threads | Threads container and `threads_publish` | `ACCESS_TOKEN` |
| LinkedIn | Versioned Posts API plus Images/Videos upload | `ACCESS_TOKEN`, `API_VERSION` |
| WhatsApp | Cloud API Messages | `ACCESS_TOKEN`, `PHONE_NUMBER_ID` |

See `apps/app/.env.example` for the complete checked-in variable list.

## Switching Facebook and Instagram from Buffer to Meta

1. Check both publishing queues for pending posts. Existing posts can refer
   to a Buffer channel even after the account changes. Keep the original
   channel IDs for rollback and leave the channels connected in Buffer.
2. For Facebook, grant `pages_show_list`, `pages_read_engagement` and
   `pages_manage_posts` before generating the Page token. For a linked Instagram professional account, grant
   `instagram_basic`, `instagram_content_publish` and `pages_read_engagement`.
   Check the token's Page ID, scopes and expiry in Meta's Access Token Debugger.
3. Use each existing account prefix. Store `ACCESS_TOKEN` as a server secret,
   set `PUBLISH_VIA=direct` and restrict `ALLOWED_DESTINATIONS` to the numeric
   Page ID for Facebook or the linked professional account ID for Instagram.
   Update `DEFAULT_DESTINATION` if set. Keep the TikTok route and Buffer keys
   unchanged. An explicit direct route ignores the Buffer key.
4. Deploy the settings, then edit each existing account. Choose **Izravno putem
   Mete**, enter the matching ID and run **Provjeri postavke poslužitelja**.
   Facebook must return that same Page ID and `can_post=true`. Instagram must
   return a publishing quota with capacity remaining. Save, reopen and repeat
   the check. Individual uploads and publication can still fail.
5. To revert, restore the original `buffer:<channel-id>` destinations and
   `PUBLISH_VIA=buffer` on the server and use **Putem Buffera** on the same
   accounts. Check delivery before retrying any pending post.

Facebook's `can_post` check confirms basic Page access. [Page videos](https://developers.facebook.com/docs/graph-api/reference/page/videos/)
require all three permissions above. If Meta returns error 200 mentioning
`pages_show_list`, authorize the missing permission for the Page, generate
a fresh Page token, and verify its scopes in the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/).
Replace only that account's Facebook `ACCESS_TOKEN` server secret and redeploy
the app. Recheck the Page before retrying just the failed Facebook post.

Threads checks the [container status](https://www.postman.com/meta/threads/request/34203612-72c20362-5b0c-4f14-b9cd-4315ff91cd85)
for each media item before assembling a carousel and for the final media
container before publishing. Only `FINISHED` allows the next step. A processing
timeout leaves the post unsent. If the publish response itself is uncertain,
check Threads before retrying.

Direct Instagram feed videos are Reels shared to the feed. Gredice checks
[Instagram container status](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
after creating the upload. While Instagram processes a Story, Reel or carousel,
**Obrada medija** keeps it in **Red objava**. You can close the browser.
Only `FINISHED` allows carousel assembly or a publish request.

The API minute dispatcher runs `instagram-processing` separately from the
hourly publishing queue and the read-only confirmation worker. Deploy API
and Admin together with the existing `SOCIAL_PUBLISHING_QUEUE_SECRET`.
The Admin worker checks due uploads in batches of four. It uses the original
ordered container IDs and rechecks the account, direct route and destination.
Temporary read failures keep the upload pending. After five minutes without
readiness, expiry or a processing error, the post is unsent and can be retried
manually. Older processing timeouts have no saved container to resume.

Before publishing a resumed upload, the worker records that it is publishing.
An interrupted publish allows a status read only. A `PUBLISHED` response
confirms delivery even without a link. An uncertain publish result requires
**Provjeri kanal**. Never repeat a publish request to resolve uncertainty.

Facebook uses separate Story and Reel endpoints. A successful upload alone does not
count as a submission. Confirm final delivery on the Page when the status
is **Poslano**.

## Instagram and Facebook through Buffer

1. Keep the existing professional Instagram account and Facebook Page connected
   in [Buffer Channels](https://publish.buffer.com/settings/channels). Each
   connection takes one slot. Threads can use its own Meta token and the
   destination `me` independently of these slots.
2. Open **Settings** for the channel in Buffer and copy its address. In
   Gredice choose **Postavke → Integracije**, then the platform and **Putem
   Buffera**. Paste the channel address. Gredice converts it to
   `buffer:<channel-id>`. Keep that value as the only permitted destination
   for a single-channel account. Direct Meta accounts keep their numeric IDs.
3. For each account, set the following fields using its platform and key.
   Replace `INSTAGRAM` with `FACEBOOK` and use the Page channel ID for Facebook.

   ```text
   SOCIAL_PROVIDER_INSTAGRAM_GREDICE_PUBLISH_VIA=buffer
   SOCIAL_PROVIDER_INSTAGRAM_GREDICE_BUFFER_KEY_PROVIDER=tiktok
   SOCIAL_PROVIDER_INSTAGRAM_GREDICE_ALLOWED_DESTINATIONS=buffer:<channel-id>
   SOCIAL_PROVIDER_INSTAGRAM_GREDICE_ENABLED=false
   ```

   Here `BUFFER_KEY_PROVIDER=tiktok` explicitly uses the existing
   `SOCIAL_PROVIDER_TIKTOK_GREDICE_BUFFER_API_KEY` on the server. It requires
   the same account key and reads only that credential, never another
   platform's destinations or enabled flag. Alternatively omit
   `BUFFER_KEY_PROVIDER` and supply the account's own `BUFFER_API_KEY`.
4. Deploy and run **Provjeri postavke poslužitelja**. The check matches both
   service and channel ID, and rejects paused, locked, disconnected and
   reminder-only channels. Review the queue before enabling each account.
   Changing the selection in the form alone does not switch the server route.

Gredice schedules locally and submits once when due. Instagram sends a
single feed video as a Reel. Facebook link cards use a post without media.
Stories take one media file. Instagram and Facebook support Stories directly
and through Buffer. **Oboje** sends one
feed post and one Story to each compatible destination by default, with a
feed post only on other channels. **Story** skips incompatible destinations.
The composer renders optional Story text directly into the media. Use
**Dodaj medije** to edit files from outside Gredice storage. Edited video
requires browser support for MP4 encoding with audio preservation.
Check final delivery in Buffer before retrying an uncertain response.
A failed submission never falls back to Graph.

## TikTok through Buffer

1. Find the existing TikTok handle under [Buffer Channels](https://publish.buffer.com/settings/channels).
   In Gredice choose **Postavke → Integracije → TikTok**, enter the same
   `@handle` and choose the account key. This example uses `gredice`.
2. Check [Buffer API settings](https://publish.buffer.com/settings/api) for a
   key with `account:read`, `posts:read`, `posts:write`, `assets:read` and
   `assets:write`. Check for existing users of the key before rotating it.
   Store the secret in `SOCIAL_PROVIDER_TIKTOK_GREDICE_BUFFER_API_KEY` in
   the app's server environment. Keep the key out of the admin form.
3. Configure the same deployment with the following values. Replace the
   example handle with the actual handle.

   ```dotenv
   SOCIAL_PROVIDER_TIKTOK_GREDICE_PUBLISH_VIA=buffer
   SOCIAL_PROVIDER_TIKTOK_GREDICE_ALLOWED_DESTINATIONS=@gredice
   SOCIAL_PROVIDER_TIKTOK_GREDICE_ENABLED=false
   ```

4. Deploy and run **Provjeri postavke poslužitelja**. The check works while
   sending is disabled. Each permitted handle must match one TikTok channel
   across the key's organizations. Reconnect, unlock or resume a paused
   channel in Buffer before proceeding. Review queued posts and visibility
   before setting `ENABLED=true` for this account and activating it in Gredice.

Gredice owns the schedule. When due, the app verifies the channel again,
[uploads public HTTPS media to Buffer](https://developers.buffer.com/guides/hosting-media.html)
and sends a single automatic `shareNow` request with the ready asset IDs.
Use one MP4, MOV or WebM video, or up to ten photos. For features requiring
manual editing in TikTok, use [Notify Me in Buffer](https://support.buffer.com/articles/using-tiktok-with-buffer-oGEroY9Of2)
instead of scheduling the same post twice.

**Poslano** means Buffer accepted the submission. Check final delivery in Buffer,
especially before retrying an unconfirmed submission. Buffer posts do not use
Direct Post's `PRIVACY_LEVEL` or `SELF_ONLY` default. There is no automatic
retry or fallback to Direct Post. Existing direct accounts without a Buffer key
keep their route. Set `PUBLISH_VIA=direct` explicitly when sharing a Buffer key
across mixed accounts.

## Destination formats

- Reddit: subreddit without `r/`.
- Instagram: Instagram professional account ID or Buffer channel destination.
- Facebook: Facebook Page ID or Buffer channel destination.
- Google Business: `accounts/{accountId}/locations/{locationId}`.
- X: profile handle, used for the permalink.
- TikTok via Buffer uses the allowlisted handle. Direct Post uses the token owner.
- Threads: Threads user ID or `me`.
- LinkedIn: `urn:li:organization:{id}` or `urn:li:person:{id}`.
- WhatsApp: recipient phone number in international format without `+`.

## Media behavior

- Media URLs must be public and fetchable by either `apps/app` or the provider.
- Instagram, Facebook, TikTok, Threads, Google Business, and WhatsApp can pull
  public media URLs directly.
- X and LinkedIn media is downloaded by `apps/app` and uploaded to the provider
  before the post is created.
- LinkedIn direct publishing supports one media item per organic post in the
  current adapter. Organic carousel is not enabled because LinkedIn documents
  carousel publishing as sponsored-only.
- WhatsApp support is direct Cloud API messaging. It is not public Status or
  Channel publishing.

## Launch guardrails

1. Keep every provider disabled until credentials and destination allowlists are
   configured in the target environment.
2. Use sandbox, private, or self-only visibility where the provider supports it.
   Treat automatic Buffer submissions as live posts.
3. Publish one low-risk smoke-test post per provider.
4. Verify provider-side visibility and returned post/message IDs.
5. Enable public destinations only after Operations and Engineering sign off.

Rollback is provider-local: set `SOCIAL_PROVIDER_<PROVIDER>_ENABLED=false`.
