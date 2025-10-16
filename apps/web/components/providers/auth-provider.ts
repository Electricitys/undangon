"use client";

import type {
  AuthActionResponse,
  AuthProvider,
  CheckResponse,
  OnErrorResponse,
} from "@refinedev/core";
import type { Auth, User } from "./payload-types";
import { clientSDK } from "./client-sdk";
import { useLocalStorage } from "../hooks/use-local-storage";

type LoginResult = {
  exp?: number;
  message: string;
  token?: string;
  user: User;
  errors?: { message: string }[];
};

type LoginParams =
  | {
      provider: "local";
      email: string;
      password: string;
      rememberMe: boolean;
      redirectTo: string;
    }
  | { provider: "google"; redirectTo: string }
  | { provider: "github"; redirectTo: string };

export const authProvider = (): AuthProvider => {
  const client = clientSDK;
  const [token, setToken, removeToken] = useLocalStorage("undangon-token", "");
  const [tokenExpireDate, setTokenExpireDate, removeTokenExpireDate] =
    useLocalStorage<number | undefined>("undangon-token-expire", undefined);
  const result = {
    // required methods
    login: async (params: LoginParams): Promise<AuthActionResponse> => {
      let result: AuthActionResponse = {
        success: false,
        redirectTo: params.redirectTo,
      };
      try {
        if (params.provider === "local") {
          const res = (await client.login(
            {
              collection: "users",
              data: {
                email: params.email,
                password: params.password,
              },
            },
            { credentials: "include" }
          )) as LoginResult;
          if (res.errors) {
            result.success = false;
            result.error = new Error(res.errors[0]?.message);
          } else {
            result.success = true;
            result.successNotification = {
              message: "Login Successful",
              description: "You have successfully logged in.",
            };
            if (res.token) {
              setTokenExpireDate(res.exp);
              setToken(res.token);
            }
          }
        }
      } catch (err) {
        console.log("error", err);
      }
      return result;
    },
    check: async (params: any): Promise<CheckResponse> => {
      const result: CheckResponse = {
        authenticated: false,
      };

      if (!token) return result;
      if (Date.now() / 1000 > tokenExpireDate!) {
        const res = await client.refreshToken(
          { collection: "users" },
          {
            credentials: "include",
            // headers: { Authorization: `JWT ${token}` }
          }
        );

        if (res.refreshedToken) {
          setTokenExpireDate(res.exp);
          setToken(res.refreshedToken);
        }
        if ((res as any).errors) {
          result.authenticated = false;
          result.redirectTo = "/login";
        }
        console.log(res);
      } else {
        result.authenticated = true;
      }
      return result;
    },
    logout: async (params: any): Promise<AuthActionResponse> => {
      const res = await client.request({
        path: `/users/logout`,
        method: "POST",
        init: {
          credentials: "include",
          // headers: { Authorization: `JWT ${token}` }
        },
      });
      removeToken();
      removeTokenExpireDate();
      console.log("LogOut", res);
      return {
        success: true,
      };
    },
    onError: async (params: any): Promise<OnErrorResponse> => {
      return {};
    },
    // optional methods
    register: async (params: any): Promise<AuthActionResponse> => {
      return {
        success: true,
      };
    },
    forgotPassword: async (params: any): Promise<AuthActionResponse> => {
      return {
        success: true,
      };
    },
    updatePassword: async (params: any): Promise<AuthActionResponse> => {
      return {
        success: true,
      };
    },
    getPermissions: async (params: any): Promise<unknown> => {
      return {
        success: true,
      };
    },
    getIdentity: async (params: any): Promise<User> => {
      await result.check(params);
      const res = await client.me(
        { collection: "users" },
        {
          // headers: { Authorization: `JWT ${token}` },
          credentials: "include",
        }
      );
      return res.user;
    },
  };
  return result;
};
