import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ErrorHttp } from '../utils/http.js';
export const MAX_FOTO = 3 * 1024 * 1024;
export const r2Disponible = () => ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET'].every(k => process.env[k]);
export function validarFoto({ tipo, tamano }) {
  if (!['image/jpeg','image/png','image/webp'].includes(tipo) || !Number.isInteger(tamano) || tamano < 1 || tamano > MAX_FOTO)
    throw new ErrorHttp(422, 'FOTO_INVALIDA', 'Usa JPG, PNG o WebP de hasta 3 MB.');
}
export function crearR2({ cliente, firmar = getSignedUrl } = {}) {
  function s3() {
    if (!r2Disponible()) throw new ErrorHttp(503, 'R2_DESACTIVADO', 'Las fotos no están disponibles: falta configurar R2.');
    return cliente ?? new S3Client({ region: 'auto', endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } });
  }
  return {
    put: (clave, tipo, tamano) => { validarFoto({ tipo, tamano }); return firmar(s3(), new PutObjectCommand({ Bucket: process.env.R2_BUCKET, Key: clave, ContentType: tipo, ContentLength: tamano }), { expiresIn: 300, signableHeaders: new Set(['content-type','content-length']) }); },
    get: clave => firmar(s3(), new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: clave }), { expiresIn: 300 }),
    borrar: clave => s3().send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: clave })),
    async verificar(foto) {
      const h = await s3().send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET, Key: foto.clave }));
      if (h.ContentLength !== foto.tamano || h.ContentType !== foto.tipo) throw new ErrorHttp(422, 'FOTO_INVALIDA', 'El archivo subido no coincide con el tamaño o tipo declarado.');
    },
  };
}
export const r2 = crearR2();
