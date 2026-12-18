# Gredice social covers

![Gredice garden with a ladybird, tomatoes, sunflowers and the green logotype](./Gredice-cover.png)

## Live covers

These are the files uploaded to the Gredice accounts and checked on 18 December 2026. A repository change does not update a social account. Upload the replacement in the corresponding editor and update this table after verifying the result.

| Destination | Upload | Dimensions | Placement |
| --- | --- | --- | --- |
| [Facebook Page](https://www.facebook.com/profile.php?id=61572108740169) | [Gredice-Facebook.png](./Gredice-Facebook.png) | 1664 × 936 | Center the image in Meta Business Suite. Extra sky and grass allow for different cover heights. |
| [Reddit profile u/Gredice](https://www.reddit.com/user/Gredice/) | [Gredice-Reddit-profile.jpg](./Gredice-Reddit-profile.jpg) | 1232 × 448 | Use **Edit profile banner** on the profile card. The JPEG fits the 500 KB upload limit. |
| [Reddit community r/gredice](https://www.reddit.com/r/gredice/) on desktop | [Gredice-Reddit-community.png](./Gredice-Reddit-community.png) | 2144 × 256 | Use **Banner image**. The shallow crop keeps the full wordmark and ladybird visible above the community title. |
| [Reddit community r/gredice](https://www.reddit.com/r/gredice/) in the app | [Gredice-Reddit-mobile.png](./Gredice-Reddit-mobile.png) | 1620 × 540 | Use **Mobile banner image**. This taller version shows the garden around the logo in the mobile preview. |

For the community, open **Community appearance → Banner**, set both images, go back one level and select **Save**. Reload the community and reopen the editor to check both slots. The profile banner and the round account icons have separate controls.

## X profile header

For [@gredicecom on X](https://x.com/gredicecom), use [Gredice-Reddit-mobile.png](./Gredice-Reddit-mobile.png). This 1620 × 540 image doubles as the Reddit mobile banner. Its 3:1 layout keeps the wordmark centered and clear of the round profile photo in the lower left.

Open **Edit profile** and select the camera on the header. Upload the PNG at its original zoom, apply the crop and save. Reload the profile to check the full wordmark before adding X to the live covers table.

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
