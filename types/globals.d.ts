export {};

declare global {
  interface CustomJwtSessionClaims {
    metadata: {
      role?: "student" | "admin" | "superadmin";
    };
  }
}
