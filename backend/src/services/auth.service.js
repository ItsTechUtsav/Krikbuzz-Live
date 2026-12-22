
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../config/database");

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Generate JWT token
function generateToken(user) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    { role: user.role },
    secret,
    {
      subject: user.id,
      expiresIn: "7d",
    }
  );
}

// Signup a new fan
async function signup({ name, email, password }) {
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string"
  ) {
    throw createError("Name, email and password are required", 400);
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanName || cleanName.length > 80) {
    throw createError("Name must be between 1 and 80 characters", 400);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw createError("Please enter a valid email address", 400);
  }

  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw createError("Password must be at least 8 characters and at most 72 bytes", 400);
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (existingUser) {
    throw createError("Email already registered", 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  let user;

try {
  user = await prisma.user.create({
    data: {
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: "FAN",
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });
} catch (error) {
  if (error.code === "P2002") {
    throw createError("Email already registered", 409);
  }

  throw error;
}

  const token = generateToken(user);

  return { token, user };
}

// Login an existing user
async function login({ email, password }) {
  if (typeof email !== "string" || typeof password !== "string") {
    throw createError("Email and password are required", 400);
  }

  const cleanEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (!user) {
    throw createError("Invalid email or password", 401);
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw createError("Invalid email or password", 401);
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  const token = generateToken(safeUser);

  return {
    token,
    user: safeUser,
  };
}

module.exports = { signup, login };
