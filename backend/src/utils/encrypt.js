const crypto = require('crypto');
require('dotenv').config();

const ALGORITHM = 'aes-256-cbc';
const rawKey = process.env.AES_SECRET_KEY || 'HrmsAes32CharSecretKey20241234AB';
const SECRET_KEY = Buffer.alloc(32); // always exactly 32 bytes, zero-padded
Buffer.from(rawKey, 'utf8').copy(SECRET_KEY);
const IV_LENGTH = 16;

/**
 * Encrypt a plain text string → returns "iv:encrypted" hex string
 */
function encrypt(text) {
  if (text === null || text === undefined) return null;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, SECRET_KEY, iv);
  let encrypted = cipher.update(String(text), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

/**
 * Decrypt "iv:encrypted" hex string → original plain text
 */
function decrypt(encryptedText) {
  if (!encryptedText || typeof encryptedText !== 'string' || !encryptedText.includes(':')) return encryptedText;
  const [ivHex, encrypted] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, SECRET_KEY, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

module.exports = { encrypt, decrypt };
