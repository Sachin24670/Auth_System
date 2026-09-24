import Redis from "ioredis";

let redisUnavailable = false;

export const redis = new Redis({
  host: "127.0.0.1",
  port: 6379,
  connectTimeout: 3000,
  maxRetriesPerRequest: null,
  enableOfflineQueue: false,
  retryStrategy(times) {
    return Math.min(times * 1000, 30000);
  },
});

redis.on("error", (error) => {
  if (!redisUnavailable) {
    console.error("Redis unavailable:", error.message);
    redisUnavailable = true;
  }
});

redis.on("ready", () => {
  if (redisUnavailable) {
    console.log("Redis connection restored");
  } else {
    console.log("Redis connected");
  }

  redisUnavailable = false;
});
