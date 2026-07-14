import { ProjectData } from "../provider";

export const normalizeProjectData = (
  ...args: Partial<ProjectData>[]
): ProjectData => {
  const data: any = args.reduce(
    (acc, curr) => ({
      ...acc,
      ...curr,
      pages: [...(acc.pages || []), ...(curr.pages || [])],
      styles: [...(acc.styles || []), ...(curr.styles || [])],
      assets: [...(acc.assets || []), ...(curr.assets || [])],
      fontFamilies: [...(acc.fontFamilies || []), ...(curr.fontFamilies || [])],
    }),
    {},
  );
  return data;
};
