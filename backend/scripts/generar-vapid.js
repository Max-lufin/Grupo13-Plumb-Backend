import * as webpush from 'web-push';
const claves = webpush.generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${claves.publicKey}\nVAPID_PRIVATE_KEY=${claves.privateKey}`);
