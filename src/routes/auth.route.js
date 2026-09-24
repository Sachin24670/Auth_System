import { Router } from "express";
import {
  changePassword,
  forgetPassword,
  login,
  logout,
  refreshToken,
  register,
} from "../controller/auth.controller.js";
import { loginRateLimiter } from "../middleware/loginRateLimiter.js";
import { verifyAccessToken } from "../middleware/verifyToken.js";

const authRouter = Router();

authRouter.post("/register", register);
authRouter.post("/login", loginRateLimiter, login);
authRouter.post("/logout", verifyAccessToken, logout);
authRouter.get("/refresh-token", refreshToken);
authRouter.post("/change-password", verifyAccessToken, changePassword);
authRouter.post("/forget-password", forgetPassword)

export default authRouter;
