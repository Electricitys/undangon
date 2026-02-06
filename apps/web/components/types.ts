import { User } from "./providers/payload-types";

export type CookieToken = {
  collection: string;
  email: string;
  exp: number;
  iat: number;
  id: number;
  name: string | null;
  roles: User["roles"];
  sid: string;
  username: string;
};
