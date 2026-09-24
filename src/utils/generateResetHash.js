import crypto from "crypto";

export const createResetToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

export const createResetTokenHash = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};
