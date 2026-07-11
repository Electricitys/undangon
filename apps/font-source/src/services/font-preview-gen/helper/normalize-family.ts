import slugify from "slugify";

export const normalizeFamily = (family: string) => {
  return slugify(family, {
    lower: true,
    trim: true,
  });
};
