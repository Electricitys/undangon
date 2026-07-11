import express from "express";
import { fontGenRouter } from "../services/font-preview-gen/router";

export const router = express.Router();

router.use("/font", fontGenRouter);
