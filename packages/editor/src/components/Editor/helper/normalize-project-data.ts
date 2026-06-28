import { ProjectData } from "grapesjs";

export const normalizeProjectData = (...args: ProjectData[]): ProjectData => {
  const data: ProjectData = args.reduce(
    (acc, curr) => ({
      ...acc,
      ...curr,
      pages: [...(acc.pages || []), ...(curr.pages || [])],
      styles: [...(acc.styles || []), ...(curr.styles || [])],
      assets: [...(acc.assets || []), ...(curr.assets || [])],
    }),
    {},
  );
  return data;
};
