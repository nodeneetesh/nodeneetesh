// Full rectangular photo, without cropping or masking.
import sharp from "sharp";
const N = 64;
export async function photoGrid(file) {
  const {width, height} = await sharp(file).metadata();
  const rows = Math.max(1, Math.round(N * height / width));
  const {data, info} = await sharp(file).resize(N, rows, {fit:"fill", kernel:"mitchell"}).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const lum = Array.from({length:N*rows}, (_,i) => 0.2126*data[i*info.channels]+0.7152*data[i*info.channels+1]+0.0722*data[i*info.channels+2]);
  const vals = [...lum].sort((a,b)=>a-b);
  const lo=vals[Math.floor(vals.length*.03)], hi=vals[Math.floor(vals.length*.97)];
  const cells=Int8Array.from(lum,l=>Math.round(Math.pow(Math.min(1,Math.max(0,(l-lo)/Math.max(1,hi-lo))),.85)*6));
  return {size:N, rows, cells};
}
