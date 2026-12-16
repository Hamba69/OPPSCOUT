import { generateVAPIDKeys } from "web-push";

// Run once: `npm run push:keys`. Put both values in Vercel (Production and Preview) and in the GitHub Actions
// secrets. Changing the keys later stops every existing device from receiving pushes until it turns them on again.
const keys = generateVAPIDKeys();
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY="${keys.publicKey}"`);
console.log(`VAPID_PRIVATE_KEY="${keys.privateKey}"`);
