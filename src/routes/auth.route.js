import { Router } from "express";
import { login, logout, register } from "../controller/auth.controller.js";
import { loginRateLimiter } from "../middleware/loginRateLimiter.js";
import { verifyAccessToken } from "../middleware/verifyToken.js";

const authRouter = Router()

authRouter.post("/register",register)
authRouter.post("/login",loginRateLimiter,login)
authRouter.post("/logout",verifyAccessToken,logout)


export default authRouter