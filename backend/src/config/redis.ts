import Redis from 'ioredis';
import { env } from './env';
import { EventEmitter } from 'events';

class RedisManager {
  private client: Redis | null = null;
  private subscriber: Redis | null = null;
  private publisher: Redis | null = null;
  private memoryBus = new EventEmitter();
  private memoryStore = new Map<string, { value: string; expiresAt?: number }>();
  public isRedisConnected = false;

  constructor() {
    this.memoryBus.setMaxListeners(100);
  }

  async init() {
    try {
      this.client = new Redis(env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        retryStrategy: (times) => {
          if (times > 3) {
            console.warn('[Redis] Maximum connection retries exceeded. Operating with in-memory fallback.');
            return null;
          }
          return 2000;
        },
      });

      this.client.on('connect', () => {
        this.isRedisConnected = true;
        console.log('[Redis] Connected to Redis server.');
      });

      this.client.on('error', (err) => {
        if (this.isRedisConnected) {
          console.warn('[Redis] Redis error:', err.message);
        }
      });

      await this.client.connect();

      this.publisher = this.client.duplicate();
      this.subscriber = this.client.duplicate();
      await this.publisher.connect();
      await this.subscriber.connect();
    } catch {
      this.isRedisConnected = false;
      console.warn('[Redis] Standalone Redis not reachable. Using embedded in-memory cache and pub/sub bus.');
    }
  }

  // Cache Operations
  async get(key: string): Promise<string | null> {
    if (this.isRedisConnected && this.client) {
      try {
        return await this.client.get(key);
      } catch {
        // fallback
      }
    }
    const item = this.memoryStore.get(key);
    if (!item) return null;
    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.isRedisConnected && this.client) {
      try {
        if (ttlSeconds) {
          await this.client.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, value);
        }
        return;
      } catch {
        // fallback
      }
    }
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined;
    this.memoryStore.set(key, { value, expiresAt });
  }

  async del(key: string): Promise<void> {
    if (this.isRedisConnected && this.client) {
      try {
        await this.client.del(key);
      } catch {
        // fallback
      }
    }
    this.memoryStore.delete(key);
  }

  // Pub/Sub Operations
  async publish(channel: string, message: string): Promise<void> {
    if (this.isRedisConnected && this.publisher) {
      try {
        await this.publisher.publish(channel, message);
        return;
      } catch {
        // fallback
      }
    }
    this.memoryBus.emit(channel, message);
  }

  async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
    if (this.isRedisConnected && this.subscriber) {
      try {
        await this.subscriber.subscribe(channel);
        this.subscriber.on('message', (ch, msg) => {
          if (ch === channel) {
            callback(msg);
          }
        });
        return;
      } catch {
        // fallback
      }
    }
    this.memoryBus.on(channel, callback);
  }
}

export const redis = new RedisManager();
