import { useSelect } from "@refinedev/core";
import type { ReactNode } from "react";
import type { Choices, Option, OptionSource } from "./types";

export type ResolvedOptions = {
  options: Option[];
  loading: boolean;
  /** Only set when the source opted into `searchable`. */
  onSearch?: (value: string) => void;
};

type OptionsProps = Choices & {
  /**
   * The value(s) the field currently holds. Handed to `useSelect` so the
   * selected record is fetched by id even when it falls outside the page of
   * options we loaded — without it, a Radix `Select` has no `SelectItem` to
   * match and silently renders its placeholder over a real stored value.
   */
  selected?: string | number | (string | number)[];
  children: (resolved: ResolvedOptions) => ReactNode;
};

/**
 * Resolves a `FormInput`'s choices, static or fetched, and hands them to
 * `children`.
 *
 * The render prop is not decoration: `useSelect` is a hook, and the places that
 * need options — `FormInput`'s `switch`, which builds a plain closure, and its
 * `repeater` early-return above it — cannot legally call one. Branching into a
 * child component moves the hook into its own component, and because a call
 * site's `source`/`options` shape is fixed for the component's whole life, the
 * branch never flips and hook order stays stable.
 */
export const Options = ({ children, selected, ...choices }: OptionsProps) =>
  choices.source ? (
    <FetchedOptions source={choices.source} selected={selected}>
      {children}
    </FetchedOptions>
  ) : (
    children({ options: choices.options ?? [], loading: false })
  );

const FetchedOptions = ({
  source,
  selected,
  children,
}: {
  source: OptionSource;
  selected?: OptionsProps["selected"];
  children: OptionsProps["children"];
}) => {
  // `defaultValue` resolves through `useMany`, which looks records up *by id*.
  // Handing it a slug would fire a request that can only miss, so a source that
  // stores something other than the id leans on the unknown-value fallback in
  // the control instead.
  const storesId = !source.optionValue || source.optionValue === "id";

  const { options, query, onSearch } = useSelect({
    resource: source.resource,
    optionLabel: source.optionLabel as never,
    optionValue: source.optionValue as never,
    filters: source.filters,
    sorters: source.sorters,
    meta: source.meta,
    pagination: { currentPage: 1, pageSize: source.pageSize ?? 100 },
    defaultValue: storesId ? selected : undefined,
  });

  return children({
    options: options as Option[],
    loading: query.isFetching,
    onSearch: source.searchable ? onSearch : undefined,
  });
};
