import { createContext, useContext } from "react";
import type { LiveUser } from "../adapters/platform";
export const UserContext = createContext<LiveUser | null>(null);
export function useLiveUser() {
  const user = useContext(UserContext);
  if (!user) throw Error("Thiếu phiên làm việc");
  return user;
}
