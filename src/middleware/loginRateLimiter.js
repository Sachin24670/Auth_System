import { redis } from "../config/redis.config.js"
export const loginRateLimiter = async (req, res, next) => {
    if (process.env.REDIS_ENABLED !== "true" || redis.status !== "ready") {
        return next();
    }

    try {
        const ip = req.ip
        const key = `rate_limit:login:${ip}`

        const attempts = await redis.incr(key)

        if (attempts === 1) {
            await redis.expire(key, 15 * 60);
        }

        if (attempts > 5) {
            const ttl = await redis.ttl(key)
            return res.status(429).json({ message: `Too many attempts try again after ${ttl} seconds` })
        }
        next()
    } catch (error) {
        console.log(error.message);
        next()
    }
}