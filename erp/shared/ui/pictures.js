// Reference pictures: the client adds them to a request (portal 02 REVIEWS, 06 HEALTH CENTER); client and staff see them as thumbnails.
// Each picture is made smaller in the browser first: quick on a phone, under the online upload limit, and the hidden photo data
// (such as the place it was taken) is not sent.
import { h, modal, card, fmt, toast } from './ui.js';
import { app, get, upload } from './core.js';

export const MAX_PICTURES = 5;
const MAX_SIDE = 1600;

async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw new Error(`${file.name} CANNOT BE READ // USE A JPG OR PNG PICTURE`); }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error(`${file.name} CANNOT BE READ // USE A JPG OR PNG PICTURE`);
  const name = (file.name.replace(/\.[^.]*$/, '').slice(0, 80) || 'picture') + '.jpg';
  return { file: new File([blob], name, { type: 'image/jpeg' }), name, preview: c.toDataURL('image/jpeg', 0.6), sent: false };
}

/** Form field for formModal: { name, label, type: 'custom', control: picturePicker() }. Its value is the list of pictures for sendPictures(). */
export function picturePicker() {
  const items = []; let busy = 0;
  const input = h('input', { class: 'pic-input', type: 'file', accept: 'image/png,image/jpeg', multiple: true });
  const thumbs = h('div', { class: 'pics' }); const msg = h('div', { class: 'err', role: 'alert' });
  const draw = () => thumbs.replaceChildren(...items.map((p) => h('div', { class: 'pic' }, h('img', { src: p.preview, alt: p.name }),
    h('button', { class: 'x-btn', type: 'button', 'aria-label': `Remove ${p.name}`, title: 'Remove', on: { click: () => { items.splice(items.indexOf(p), 1); draw(); } } }, '✕'))));
  input.addEventListener('change', async () => {
    const files = [...input.files]; input.value = ''; msg.textContent = '';
    busy++;
    for (const f of files) {
      if (items.length >= MAX_PICTURES) { msg.textContent = `UP TO ${MAX_PICTURES} PICTURES`; break; }
      try { items.push(await shrink(f)); draw(); } catch (e) { msg.textContent = e.message; }
    }
    busy--;
  });
  return { input, el: h('div', {}, input, thumbs, msg), get: () => [...items], error: () => (busy ? 'PLEASE WAIT // THE PICTURES ARE STILL LOADING' : '') };
}

/** Sends the pictures one by one to api/<module>.php?action=picture. A picture that already arrived is not sent twice on a retry. */
export async function sendPictures(module, id, list) {
  if (app.offline) return;
  for (const p of list || []) {
    if (p.sent) continue;
    await upload(module, 'picture', { id }, p.file); p.sent = true;
  }
}

const isPicture = (f) => /^image\/(png|jpeg)$/.test(f.Mime1 || '') && !f.Url1 && !Number(f.isLink);
/** Splits files into pictures (thumbnails) and the rest (download list). */
export const splitPictures = (files) => ({ pictures: files.filter(isPicture), rest: files.filter((f) => !isPicture(f)) });

/** Thumbnails; a click opens the full picture. src(file) = the permission-checked address. */
export function pictureGrid(files, src) {
  return h('div', { class: 'pics' }, files.map((f) => h('button', { class: 'pic', type: 'button', title: f.Name1, 'aria-label': `Open picture ${f.Name1}`,
    on: { click: () => (app.offline ? toast('FILES ARE NOT AVAILABLE IN OFFLINE PREVIEW', 'warn') : modal({ title: f.Name1, wide: true, body: h('img', { class: 'pic-full', src: src(f), alt: f.Name1 }) })) } },
  app.offline ? f.Name1 : h('img', { src: src(f), alt: f.Name1, loading: 'lazy' }), h('span', { class: 'mono small muted' }, fmt.date(f.FILdate1)))));
}

/** Staff: the pictures the client sent on a record, or null when there are none. */
export async function clientPictures(ref) {
  const list = splitPictures((await get('common', 'files', { ref })).filter((f) => Number(f.fromClient))).pictures.reverse();
  return list.length ? card(`PICTURES FROM THE CLIENT (${list.length})`, pictureGrid(list, (f) => `api/common.php?action=file&id=${f.FILid1}`)) : null;
}
