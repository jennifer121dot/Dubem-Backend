const crypto = require('crypto');
const logger = require('../config/logger');

class Encryption {
  constructor() {
    this.algorithm = 'aes-256-gcm';
    this.key = process.env.ENCRYPTION_KEY;
    
    if (!this.key || this.key.length !== 32) {
      throw new Error('ENCRYPTION_KEY must be 32 bytes');
    }
  }

  encrypt(text) {
    try {
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv(
        this.algorithm,
        Buffer.from(this.key, 'utf-8'),
        iv
      );
      
      let encrypted = cipher.update(text, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      const authTag = cipher.getAuthTag();
      
      return {
        iv: iv.toString('hex'),
        encrypted: encrypted,
        authTag: authTag.toString('hex')
      };
    } catch (error) {
      logger.error('Encryption error:', error);
      throw new Error('Failed to encrypt data');
    }
  }

  decrypt(encryptedData) {
    try {
      const { iv, encrypted, authTag } = encryptedData;
      
      const decipher = crypto.createDecipheriv(
        this.algorithm,
        Buffer.from(this.key, 'utf-8'),
        Buffer.from(iv, 'hex')
      );
      
      decipher.setAuthTag(Buffer.from(authTag, 'hex'));
      
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch (error) {
      logger.error('Decryption error:', error);
      throw new Error('Failed to decrypt data');
    }
  }

  hash(text, salt = null) {
    try {
      const actualSalt = salt || crypto.randomBytes(16).toString('hex');
      const hash = crypto
        .pbkdf2Sync(text, actualSalt, 100000, 64, 'sha512')
        .toString('hex');
      
      return {
        hash,
        salt: actualSalt
      };
    } catch (error) {
      logger.error('Hashing error:', error);
      throw new Error('Failed to hash data');
    }
  }

  verify(text, hash, salt) {
    try {
      const { hash: newHash } = this.hash(text, salt);
      return newHash === hash;
    } catch (error) {
      logger.error('Hash verification error:', error);
      return false;
    }
  }

  generateRandomKey(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }
}

module.exports = {
  Encryption,
  encrypt: (text) => {
    const instance = new Encryption();
    return instance.encrypt(text);
  },
  decrypt: (encryptedData) => {
    const instance = new Encryption();
    return instance.decrypt(encryptedData);
  }
};