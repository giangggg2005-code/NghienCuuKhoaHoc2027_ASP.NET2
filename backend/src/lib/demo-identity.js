/** Reserved, non-routable addresses owned by the explicit local demo dataset. */
export const isDemoEmail = (email) =>
  typeof email === "string" &&
  /^[^@\s]+@pd-demo(?:-[0-9a-f]{8})?\.invalid$/i.test(email);
