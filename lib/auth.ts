import bcrypt from "bcryptjs";
import z from "zod";
import { query } from "./db";

const SALT_ROUNDS = 10;

export const registerSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(2, "Name must be at least 2 characters"),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export async function hashPassword(password: string) {
  return await bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return await bcrypt.compare(password, hash);
}

export async function createUser(data: RegisterInput) {
  // validate the data
  const validated = registerSchema.parse(data);

  // Check if the user already exists
  const existingUser = await query("SELECT * FROM users WHERE email = $1", [
    validated.email,
  ]);

  // If it does, throw an error
  if (existingUser.rows.length > 0) {
    throw new Error("User with this email already exists");
  }
  // If it doesn't, hash the password
  const hashedPassword = await hashPassword(validated.password);
  // Insert the user into the database
  const result = await query(
    "INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)",
    [validated.email, hashedPassword, validated.name]
  );
  // Return the user
  return result.rows[0];
}

export async function authenticateUser(data: LoginInput) {
  // validate the data
  const validated = loginSchema.parse(data);
  // Check if the user already exists
  const existingUser = await query("SELECT * FROM users WHERE email = $1", [
    validated.email,
  ]);
  // if not; throw an error
  if (existingUser.rows.length === 0) {
    throw new Error("Invalid email or password");
  }
  // if yes, verify the the password
  const user = existingUser.rows[0];
  const isValid = await verifyPassword(validated.password, user.password_hash);
  // if it doesn't match; throw an error
  if (!isValid) {
    throw new Error("Invalid email or password");
  }
  // if it does match; return the user
  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

export async function getUserByEmail(email: string) {
  const result = await query("SELECT * FROM users WHERE email = $1", [email]);
  return result.rows[0] || null;
}

export async function getUserById(id: number) {
  const result = await query("SELECT * FROM users WHERE id = $1", [id]);
  return result.rows[0] || null;
}
