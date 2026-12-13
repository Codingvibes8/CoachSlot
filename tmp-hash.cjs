const bcrypt = require('bcryptjs');
const hash = '$2b$12$lec6OiZLxLrHWlubOU1VDOEBN1n8QwPj5Q6bWgllhr9GFu5H2K3f2';
console.log('b64:', Buffer.from(hash).toString('base64'));
bcrypt.compare('CoachSlotAdmin!2026', hash).then(ok => console.log('password matches:', ok));
