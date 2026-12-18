import { userModel } from "../model/userModel.js";
import bcrypt from "bcrypt";
import {
  generateAccessToken,
  generateRefreshToken,
} from "../utils/generateToken.js";
import { sessionModel } from "../model/session.model.js";
import { hashToken } from "../utils/hashToken.js";
import jwt from "jsonwebtoken";
import {
  createResetToken,
  createResetTokenHash,
} from "../utils/generateResetHash.js";
import resetTokenModel from "../model/resetToken.model.js";

export const register = async (req, res) => {
  const { firstName, lastName, email, password } = req.body;

  if (!firstName || !lastName || !password || !email) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await userModel.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(
      password,
      Number(process.env.BCRYPT_SALT),
    );
    const user = new userModel({
      firstName,
      lastName,
      email: normalizedEmail,
      passwordHash,
    });

    await user.save();
    const accessToken = generateAccessToken({ userID: user._id });
    const refreshToken = generateRefreshToken({ userID: user._id });
    const refreshTokenHash = hashToken(refreshToken);

    await sessionModel.create({
      userID: user._id,
      refreshTokenHash,
      userAgent: req.get("user-agent"),
      ipAddress: req.ip,
    });
    res.cookie("refreshToken", refreshToken, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });

    return res.status(201).json({
      status: "true",
      message: "User successfully created",
      User: {
        firstName,
        lastName,
        email,
      },
      accessToken,
    });
  } catch (error) {
    console.log(error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await userModel.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(404).json({ message: "Invalid Credentials" });
    }

    if (!(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid Credentials" });
    }
    const accessToken = generateAccessToken({ userID: user._id });
    const refreshToken = generateRefreshToken({ userID: user._id });
    const refreshTokenHash = hashToken(refreshToken);

    await sessionModel.create({
      userID: user._id,
      refreshTokenHash,
      userAgent: req.get("user-agent"),
      ipAddress: req.ip,
    });
    res.cookie("refreshToken", refreshToken, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });

    return res.status(200).json({
      status: "true",
      message: "User login Successfully",
      User: {
        firstName: user.firstName,
        lastName: user.lastName,
        email,
      },
      accessToken,
    });
  } catch (error) {
    console.log(error.message);
    return res.status(500).json("Server Error");
  }
};

export const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ message: "No Access Token Found" });
    }

    const refreshTokenHash = hashToken(refreshToken);
    await sessionModel.findOneAndUpdate(
      { refreshTokenHash, revoke: false },
      { revoke: true },
    );

    res.clearCookie("refreshToken", {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });

    return res.status(200).json({ message: "logout Successful" });
  } catch (error) {
    console.log(error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const refreshToken = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ message: "Refresh Token not found" });
    }
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch (err) {
      return res
        .status(401)
        .json({ message: "Invalid or expired Refresh Token" });
    }

    const refreshTokenHash = hashToken(refreshToken);
    const session = await sessionModel.findOneAndUpdate(
      { refreshTokenHash, revoke: false },
      { revoke: true },
    );

    if (!session) {
      const existingSession = await sessionModel.findOne({ refreshTokenHash });
      if (existingSession?.revoke) {
        // Reuse of a rotated/revoked token indicates potential theft; revoke all active sessions.
        await sessionModel.updateMany(
          { userID: existingSession.userID, revoke: false },
          { revoke: true },
        );
        res.clearCookie("refreshToken", {
          httpOnly: true,
          sameSite: "strict",
          secure: process.env.NODE_ENV === "production",
        });
        return res.status(401).json({
          message: "Refresh token reuse detected. All sessions revoked",
        });
      }
      return res.status(401).json({ message: "Session not found or invalid" });
    }

    const accessToken = generateAccessToken({ userID: decoded.userID });
    const newRefreshToken = generateRefreshToken({ userID: decoded.userID });
    const newRefreshTokenHash = hashToken(newRefreshToken);

    await sessionModel.create({
      userID: decoded.userID,
      refreshTokenHash: newRefreshTokenHash,
      userAgent: req.get("user-agent"),
      ipAddress: req.ip,
    });

    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res
      .status(200)
      .json({ message: "Access Token refreshed Successfully", accessToken });
  } catch (err) {
    console.error("Refresh Token Error:", err.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const userID = req.user.userID;
    const user = await userModel.findById(userID);
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.passwordHash,
    );
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }
    const newPasswordHash = await bcrypt.hash(
      newPassword,
      Number(process.env.BCRYPT_SALT),
    );

    user.passwordHash = newPasswordHash;
    user.passwordChangedAt = Date.now();
    await user.save();

    await sessionModel.updateMany({ userID, revoke: false }, { revoke: true });

    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    return res
      .status(200)
      .json({ status: "Success", message: "Password Changed Successfully" });
  } catch (err) {
    console.error({ message: `${err}` });
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const forgetPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(401).json({ message: "All credentails are required" });
    }
    const user = await userModel.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid Credentials" });
    }

    const resetToken = createResetToken();
    const resetTokenHash = createResetTokenHash(resetToken);

    const passwordResetToken = new resetTokenModel({
      resetTokenHash,
      email,
      createdAt: Date.now(),
      validTill: new Date(Date.now() + 15 * 60 * 1000),
    });
    await passwordResetToken.save();

    //TODO: sending mail code

    return res.status(200).json({
      status: "success",
      message: "Password reset link sent to email",
    });
  } catch (err) {
    console.log(err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
