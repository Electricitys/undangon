export const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL as string;

export const ROLE_OPTIONS = [
  { label: "SysAdmin", value: "system-admin" },
  { label: "Admin", value: "admin" },
  { label: "User", value: "user" },
  { label: "Designer", value: "designer" },
];

export default { SERVER_URL, ROLE_OPTIONS };
