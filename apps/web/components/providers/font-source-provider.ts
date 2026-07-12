export type FontSourceItemResponse = {
  id: string;
  family: string;
  subsets: string[];
  weights: string[];
  styles: string[];
  defSubset: string;
  variable: boolean;
  lastModified: string;
  category: string;
  license: string;
  type: string;
};

export const fontSourceProvider = () => {
  return {
    getList: async () => {
      const res: FontSourceItemResponse[] = await (
        await fetch(
          "https://api.fontsource.org/v1/fonts?subsets=latin,latin-ext&variable=true",
          {
            method: "get",
          },
        )
      ).json();
      return { data: res };
    },
  };
};
