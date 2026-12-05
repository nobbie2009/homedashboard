import assert from 'node:assert/strict';
import { extractPhotosFromCloudKitResolve, extractPhotosFromRecords, pickImageDerivative } from '../cloudkit.js';
import { buildPhotoList } from '../icloud.js';

const asset = (url, extra = {}) => ({ value: { downloadURL: url, size: 1, ...extra } });

// --- CloudKit: ein Foto pro Master, keine HEIC-/Video-Derivate ---
const records = [
    // Foto 1: HEIC-Original + JPEG-Ableitungen + Live-Photo-Video
    { recordName: 'M1', recordType: 'CPLMaster', fields: {
        itemType: { value: 'public.heic' },
        resOriginalRes: asset('https://cvws.icloud-content.com/m1-orig/${f}?o=1'),
        resOriginalFileType: { value: 'public.heic' },
        resJPEGFullRes: asset('https://cvws.icloud-content.com/m1-full/${f}?o=1'),
        resJPEGFullWidth: { value: 4032 }, resJPEGFullHeight: { value: 3024 },
        resJPEGThumbRes: asset('https://cvws.icloud-content.com/m1-thumb/${f}?o=1'),
        resOriginalVidComplRes: asset('https://cvws.icloud-content.com/m1-live/${f}?o=1'),
    } },
    // Foto 2: nur JPEG-Original
    { recordName: 'M2', recordType: 'CPLMaster', fields: {
        resOriginalRes: asset('https://x/m2-orig'), resOriginalFileType: { value: 'public.jpeg' },
        resJPEGThumbRes: asset('https://x/m2-thumb'),
    } },
    // Foto 3: bearbeitet – Asset hat eigene JPEG-Version
    { recordName: 'M3', recordType: 'CPLMaster', fields: { resJPEGFullRes: asset('https://x/m3-master') } },
    { recordName: 'A3', recordType: 'CPLAsset', fields: { masterRef: { value: { recordName: 'M3' } }, resJPEGFullRes: asset('https://x/m3-edit') } },
    // Asset ohne eigene Ableitung → Master wird verwendet
    { recordName: 'A2', recordType: 'CPLAsset', fields: { masterRef: { value: { recordName: 'M2' } } } },
    // Video → wird übersprungen
    { recordName: 'M4', recordType: 'CPLMaster', fields: {
        itemType: { value: 'com.apple.quicktime-movie' },
        resJPEGMedRes: asset('https://x/m4-poster'), resVidMedRes: asset('https://x/m4-vid'),
    } },
    // Ausgeblendet → übersprungen
    { recordName: 'M5', recordType: 'CPLMaster', fields: { resJPEGFullRes: asset('https://x/m5') } },
    { recordName: 'A5', recordType: 'CPLAsset', fields: { masterRef: { value: { recordName: 'M5' } }, isHidden: { value: 1 } } },
    // Album-Hülle (Cover) zählt nicht
    { recordName: 'root', recordType: 'CMMRoot', fields: { previewData: asset('https://x/cover') } },
];

const photos = extractPhotosFromRecords(records);
assert.deepEqual(photos.map(p => p.id).sort(), ['M1', 'M2', 'M3']);
const byId = Object.fromEntries(photos.map(p => [p.id, p]));
assert.equal(byId.M1.url, 'https://cvws.icloud-content.com/m1-full/photo.jpg?o=1', 'JPEG statt HEIC, ${f} ersetzt');
assert.equal(byId.M1.width, 4032);
assert.equal(byId.M2.url, 'https://x/m2-orig', 'JPEG-Original ist anzeigbar');
assert.equal(byId.M3.url, 'https://x/m3-edit', 'bearbeitete Fassung gewinnt');

// Gleiches über die Query-Hülle; Duplikate über mehrere Seiten
assert.equal(extractPhotosFromCloudKitResolve({ records: [...records, ...records] }).length, 3);

// HEIC-Original ohne JPEG-Ableitung außer Thumbnail → Thumbnail statt Leerbild
assert.equal(pickImageDerivative({
    resOriginalRes: asset('https://x/heic'), resOriginalFileType: { value: 'public.heic' },
    resJPEGThumbRes: asset('https://x/thumb'),
}).url, 'https://x/thumb');

// Unbekanntes Schema → Fallback auf URL-Suche, Videos raus
const loose = extractPhotosFromCloudKitResolve({ foo: { bar: { downloadURL: 'https://x/a.jpg' }, vid: { downloadURL: 'https://x/v.mov' } } });
assert.deepEqual(loose.map(p => p.url), ['https://x/a.jpg']);

// --- Legacy-Album: Videos nur mit Vorschaubild ---
const stream = { photos: [
    { photoGuid: 'p1', derivatives: { '342': { checksum: 'c1s', width: '342' }, '2049': { checksum: 'c1l', width: '2049' } } },
    { photoGuid: 'v1', mediaAssetType: 'video', derivatives: {
        PosterFrame: { checksum: 'cvp', width: '1280' }, '720p': { checksum: 'cv7', width: '1280' }, '1080p': { checksum: 'cv1', width: '1920' } } },
] };
const loc = { url_location: 'l' };
const assets = {
    items: { c1s: { ...loc, url_path: '/p1s' }, c1l: { ...loc, url_path: '/p1l' }, cvp: { ...loc, url_path: '/vposter' }, cv7: { ...loc, url_path: '/v720' }, cv1: { ...loc, url_path: '/v1080' } },
    locations: { l: { scheme: 'https', hosts: ['h'] } },
};
assert.deepEqual(buildPhotoList(stream, assets).map(p => p.url), ['https://h/p1l', 'https://h/vposter']);

console.log('icloud tests ok');
