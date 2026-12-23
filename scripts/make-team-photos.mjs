/**
 * Builds web-size team photos from the full-resolution originals.
 *
 *   node scripts/make-team-photos.mjs
 *
 * Originals: public/images/agents (kept out of git: ~100 MB).
 * Output:    public/images/team
 *
 * The portraits range from close-ups to full-body, so each one is cropped 4:5
 * around the face to make the team grid look consistent.
 */
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const SRC = "public/images/agents";
const OUT = "public/images/team";

/** [file, output, face centre x, face centre y, crop width], as fractions of the photo. */
const portraits = [
  ["Allison_Gilley.jpeg", "allison-gilley", 0.44, 0.12, 0.72],
  ["Amanda_Walker.jpeg", "amanda-walker", 0.49, 0.22, 0.76],
  ["Amy_Ogle.jpeg", "amy-ogle", 0.54, 0.115, 0.56],
  ["Danielle_Tackett.jpeg", "danielle-tackett", 0.49, 0.25, 0.76],
  ["Joanna_Dowda.jpg", "joanna-dowda", 0.49, 0.4, 0.97],
  ["Katie_McClain.jpeg", "katie-mcclain", 0.55, 0.125, 0.56],
  ["Laura_Carroll.jpeg", "laura-carroll", 0.5, 0.125, 0.56],
  ["Matthew_Simmons.jpeg", "matthew-simmons", 0.47, 0.16, 0.76],
  ["Tabetha_Robison.jpeg", "tabetha-robison", 0.56, 0.125, 0.56],
  ["Tiffany_Denton.jpeg", "tiffany-denton", 0.535, 0.255, 0.6],
];
const groups = [
  ["Stateline_Agents_Group3.jpeg", "group-lake"],
];

const clamp = (v, max) => Math.round(Math.min(Math.max(v, 0), max));

await mkdir(OUT, { recursive: true });
await Promise.all(
  portraits.map(async ([file, out, fx, fy, cw]) => {
    const { data, info } = await sharp(`${SRC}/${file}`).rotate().toBuffer({ resolveWithObject: true });
    const width = Math.round(Math.min(cw * info.width, info.height / 1.25));
    const height = Math.round(width * 1.25);
    await sharp(data)
      .extract({
        left: clamp(fx * info.width - width / 2, info.width - width),
        top: clamp(fy * info.height - height * 0.33, info.height - height),
        width,
        height,
      })
      .resize({ width: 960, withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(`${OUT}/${out}.jpg`);
  }),
);
for (const [file, out] of groups) {
  await sharp(`${SRC}/${file}`).rotate().resize({ width: 2000 }).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}/${out}.jpg`);
}
