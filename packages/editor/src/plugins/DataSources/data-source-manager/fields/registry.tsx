import { TextField } from "./text-field";
import { ImageField } from "./image-field";
import { ColorField } from "./color-field";
import { FC } from "react";
import { DataRecord } from "grapesjs";

export const FieldRegistry: Record<string, FC<DataRecordFieldBaseType>> = {
  text: TextField,
  image: ImageField,
  color: ColorField,
};

export type DataRecordFieldBaseType = {
  record: DataRecord;
  name: string;
}
