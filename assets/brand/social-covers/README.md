# Gredice social profiles and covers

![Gredice garden with a ladybird, tomatoes, sunflowers and the green logotype](./Gredice-cover.png)

## Bios and website links

Use this 149-character Croatian bio on the six profiles below. Keep the line break after the tagline and add [https://www.gredice.com](https://www.gredice.com) as a separate website link.

```text
Klikneš, mi sadimo - ti uživaš
Par klikova i tvoje gredice su spremne! Odaberi povrće, mi ga posadimo, a ti ubrzo uživaš u plodovima svog novog vrta.
```

| Profile | Bio field | Website placement |
| --- | --- | --- |
| [Instagram @gredice_com](https://www.instagram.com/gredice_com) | **Bio** | Add the homepage under **Links**. Omit Instagram tracking parameters when copying the URL to another platform. |
| [Facebook Page](https://www.facebook.com/profile.php?id=61572108740169) | **Edit profile → Predstavljanje** on Facebook allows 255 characters. Meta Business Suite limits the bio to 101. | Use **Edit Website** in Meta Business Suite and keep the homepage public. |
| [X @gredicecom](https://x.com/gredicecom) | **Edit profile → Bio** | Put the homepage in **Website**. |
| [Threads @gredice_com](https://www.threads.com/@gredice_com) | **Bio** | **Gredice** opens the homepage. The second link, **Tvoj vrt**, needs the correction below. |
| [Reddit profile u/Gredice](https://www.reddit.com/user/Gredice/) | **Settings → Profile → About description** | Keep the homepage under **Social links** alongside Instagram and Facebook. |
| [Reddit community r/gredice](https://www.reddit.com/r/gredice/) | **Community description** in the sidebar | Under **Community Bookmarks → Gredice**, **Web stranica** opens the homepage and **Moj vrt** opens [the garden](https://vrt.gredice.com/). |

On 18 December 2026, the **Tvoj vrt** link on Threads pointed to `www.vrt.gredice.com`, which did not resolve. The working garden address is [https://vrt.gredice.com/](https://vrt.gredice.com/).

### Other profiles and listings

| Profile | Published text | Website |
| --- | --- | --- |
| [TikTok @gredice_com](https://www.tiktok.com/@gredice_com) | Uzgoji svoje povrće i bez dvorišta. 🌱 Pravi vrt vodiš na gredice.com | The domain appears as plain text in the bio. No separate website link was visible. |
| [LinkedIn company page](https://www.linkedin.com/company/gredice/) | **Tagline** — Vrt po tvom Dobiješ povrće iz svojih gredica - nit oro, nit kopo! | [www.gredice.com](https://www.gredice.com) under **About → Website** |
| [Google Business Profile](https://maps.app.goo.gl/hJbidDQzhHWGCZwS6) | Google Maps showed no separate business description. | [www.gredice.com](https://www.gredice.com) |
| [GitHub organization](https://github.com/gredice) | The organization description is empty. | [www.gredice.com](https://www.gredice.com) |
| [WhatsApp community](https://gredice.link/wa) | The public invitation shows **Gredice Zajednica**. | No website was visible on the invitation. |

LinkedIn also uses this **Overview** on its [About page](https://www.linkedin.com/company/gredice/about/).

> Zasadi, održavaj i uberi. Pomoći ćemo ti u svakom koraku i na kraju ti dostaviti svježe povrće iz tvojih gredica.

These profiles were checked on 18 December 2026. After editing a profile, reload its public view, check the full bio and open each link. Update this guide with the verified wording and destinations.

## Live covers

These are the files uploaded to the Gredice accounts and checked on 18 December 2026. A repository change does not update a social account. Upload the replacement in the corresponding editor and update this table after verifying the result.

| Destination | Upload | Dimensions | Placement |
| --- | --- | --- | --- |
| [Facebook Page](https://www.facebook.com/profile.php?id=61572108740169) | [Gredice-Facebook.png](./Gredice-Facebook.png) | 1664 × 936 | Center the image in Meta Business Suite. Extra sky and grass allow for different cover heights. |
| [Reddit profile u/Gredice](https://www.reddit.com/user/Gredice/) | [Gredice-Reddit-profile.jpg](./Gredice-Reddit-profile.jpg) | 1232 × 448 | Use **Edit profile banner** on the profile card. The JPEG fits the 500 KB upload limit. |
| [Reddit community r/gredice](https://www.reddit.com/r/gredice/) on desktop | [Gredice-Reddit-community.png](./Gredice-Reddit-community.png) | 2144 × 256 | Use **Banner image**. The shallow crop keeps the full wordmark and ladybird visible above the community title. |
| [Reddit community r/gredice](https://www.reddit.com/r/gredice/) in the app | [Gredice-Reddit-mobile.png](./Gredice-Reddit-mobile.png) | 1620 × 540 | Use **Mobile banner image**. This taller version shows the garden around the logo in the mobile preview. |
| [@gredicecom on X](https://x.com/gredicecom) | [Gredice-Reddit-mobile.png](./Gredice-Reddit-mobile.png) | 1620 × 540 | In **Edit profile**, select the banner camera. Keep the image centered at minimum zoom so the wordmark stays clear of the profile photo. Select **Apply**, then **Save**. |

For the Reddit community, open **Community appearance → Banner**, set both images, go back one level and select **Save**. Reload the community and reopen the editor to check both slots. The profile banner and the round account icons have separate controls.

## Other formats

- [Gredice-cover.png](./Gredice-cover.png) is the 2079 × 756 wide illustration for horizontal headers. Its [SVG](./Gredice-cover.svg) supplies the garden and logo layers for the Reddit layouts, including the [3:1 layout shared with X](./Gredice-Reddit-mobile.svg).
- [Gredice-Instagram.png](./Gredice-Instagram.png) is a 1080 × 1350 portrait for a feed post or the first slide of a carousel. It was prepared for future use and has not been posted.

## Editing and exporting

The wide, [Facebook](./Gredice-Facebook.svg) and [Instagram](./Gredice-Instagram.svg) layouts each embed the original illustration as `garden` and a copy of the [brand logotype](../gredice-logotype.svg) as vector paths in `logotype`. Update all three copies if the official mark changes. [Illustration prompts and references](./illustrations.json) describe how the backgrounds were made.

The Reddit [desktop](./Gredice-Reddit-community.svg) and [mobile](./Gredice-Reddit-mobile.svg) layouts reference those two layers in `Gredice-cover.svg`. Keep the files together and preserve the layer IDs. Adjust the view box and logo transform independently to change the crop. Check the wordmark at small sizes, especially where the community icon overlaps the lower left.

To rebuild the uploads from the repository root, use `rsvg-convert` from librsvg and macOS `sips`.

```sh
dir=assets/brand/social-covers
for source in "$dir"/*.svg; do
    rsvg-convert "$source" -o "${source%.svg}.png"
done

preview=$(mktemp)
rsvg-convert -w 1232 "$dir/Gredice-cover.svg" -o "$preview"
sips -s format jpeg -s formatOptions 94 "$preview" --out "$dir/Gredice-Reddit-profile.jpg"
rm "$preview"
```
