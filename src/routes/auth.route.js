import { Router } from "express";
import { login, register } from "../controller/auth.controller.js";
import { loginRateLimiter } from "../middleware/loginRateLimiter.js";

const authRouter = Router()

authRouter.post("/register",register)
authRouter.post("/login",loginRateLimiter,login)
// authRouter.post("/logout",logout)


export default authRouter