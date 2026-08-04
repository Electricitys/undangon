import { ProjectData } from "../provider";

/**
 * Ensures the collection fields GrapesJS expects are always present as arrays,
 * while preserving everything else on the incoming project data.
 */
export const normalizeProjectData = (
  data: Partial<ProjectData> = {},
): ProjectData =>
  ({
    ...data,
    pages: data.pages ?? [],
    styles: data.styles ?? [],
    assets: data.assets ?? [],
    fontFamilies: data.fontFamilies ?? [],
  }) as ProjectData;
