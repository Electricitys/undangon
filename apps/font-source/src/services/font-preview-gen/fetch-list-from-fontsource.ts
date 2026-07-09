type FontSourceResponse = {
  id: string;
  family: string;
  subsets: string[];
  weights: number[];
  styles: string[];
  defSubset: string;
  variable: boolean;
  lastModified: string;
  category: string;
  license: string;
  type: string;
};

export const fetchListFromFontSource = async (): Promise<
  FontSourceResponse[]
> => {
  return (
    await fetch("https://api.fontsource.org/v1/fonts?subsets=latin,latin-ext")
  ).json();
};
