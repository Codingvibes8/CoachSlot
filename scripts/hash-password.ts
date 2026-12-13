import "./load-env";

import bcrypt from "bcryptjs";

const password = process.argv[2];

if (!password || password.length < 10) {
  console.error('Usage: npm run hash-password -- "a-strong-password-of-10+-chars"');
  process.exit(1);
}

bcrypt.hash(password, 12).then((hash) => {
  const base64 = Buffer.from(hash, "utf8").toString("base64");
  console.log("\nAdd ONE of these to .env.local (base64 avoids dotenv `$` expansion):\n");
  console.log(`ADMIN_PASSWORD_HASH="base64:${base64}"\n`);
  console.log("On a hosting provider (env vars set directly), the raw hash also works:\n");
  console.log(`ADMIN_PASSWORD_HASH='${hash}'\n`);
});
