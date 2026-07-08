import express, { type Express as ExpressType } from "express";
import envConfigure from "./env";
import CONSTANTS from "./constants";
import { errorHandler } from "./error-handler";
import { router } from "./router";

const app: ExpressType = express();

app.use(express.json());
app.use(envConfigure(app));

app.get("/", (req, res) => {
  res.send({
    message: "Welcome to Font Source Lite API",
    version: CONSTANTS.VERSION,
  });
});

app.use("/api", router);

app.use(errorHandler);

export default app;
