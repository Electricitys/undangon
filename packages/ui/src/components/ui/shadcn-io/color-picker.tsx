"use client";

import Color, { ColorInstance } from "color";
import { PipetteIcon } from "lucide-react";
import { Slider } from "radix-ui";
import {
  type ComponentProps,
  createContext,
  EventHandler,
  FC,
  type HTMLAttributes,
  memo,
  PointerEventHandler,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { cn } from "@repo/ui/lib/utils";

// Flip to true to log internal color/position calculations to the console
// (value parsing, HSV<->HSL conversions, drag updates). Safe to leave in
// place - logging is a no-op when this is false.
const DEBUG = false;

const debugLog = (...args: unknown[]) => {
  if (DEBUG) {
    console.log(...args);
  }
};

interface ColorPickerContextValue {
  hue: number;
  saturation: number;
  lightness: number;
  alpha: number;
  mode: "hex" | "rgb" | "css" | "hsl" | string;
  setHue: (hue: number) => void;
  setSaturation: (saturation: number) => void;
  setLightness: (lightness: number) => void;
  setSaturationLightness: (saturation: number, lightness: number) => void;
  setColor: (
    hue: number,
    saturation: number,
    lightness: number,
    alpha: number,
  ) => void;
  setAlpha: (alpha: number) => void;
  setMode: (mode: string) => void;
}

const ColorPickerContext = createContext<ColorPickerContextValue | undefined>(
  undefined,
);

export const useColorPicker = () => {
  const context = useContext(ColorPickerContext);

  if (!context) {
    throw new Error("useColorPicker must be used within a ColorPickerProvider");
  }

  return context;
};

export type ColorPickerProps = HTMLAttributes<HTMLDivElement> & {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onValueChange?: (value: Parameters<typeof Color.rgb>[0]) => void;
  mode?: ColorPickerContextValue["mode"];
};

export const ColorPicker = ({
  value,
  defaultValue = "#000000",
  onChange,
  className,
  mode: defaultMode = "hex",
  ...props
}: ColorPickerProps) => {
  const safeColor = (input?: string) => {
    try {
      if (!input) return undefined;
      return Color(input);
    } catch {
      return undefined;
    }
  };

  const [inputValue, setInputValue] = useState<string>(
    value ?? defaultValue ?? "#000000",
  );

  const validColor = useMemo(() => safeColor(inputValue), [inputValue]);
  const initialColor =
    validColor ?? safeColor(defaultValue) ?? Color("#000000");

  const [hue, setHue] = useState(initialColor.hue() || 0);
  const [saturation, setSaturation] = useState(
    initialColor.saturationl() || 100,
  );
  const [lightness, setLightness] = useState(initialColor.lightness() || 50);
  const [alpha, setAlpha] = useState((initialColor.alpha() ?? 1) * 100);
  const [mode, setMode] = useState(defaultMode);

  useEffect(() => {
    if (typeof value === "string") {
      setInputValue(value);
      const color = safeColor(value);
      if (color) {
        const parsedHue = color.hue();
        const parsedSaturation = color.saturationl();
        const parsedLightness = color.lightness();

        // Hue is mathematically undefined for achromatic colors (black,
        // white, or any 0%-saturation gray) - Color() falls back to 0 for
        // these, which would otherwise snap the hue slider to the edge
        // every time a controlled `value` round-trips through black/white.
        // Keep whatever hue is already selected instead of adopting it.
        const isAchromatic =
          parsedSaturation <= 0.5 ||
          parsedLightness <= 0.5 ||
          parsedLightness >= 99.5;

        debugLog("[ColorPicker DEBUG] incoming value prop:", value, {
          parsedHue,
          parsedSaturation,
          parsedLightness,
          parsedAlpha: color.alpha(),
          isAchromatic,
        });

        if (!isAchromatic) {
          setHue(parsedHue);
        } else {
          debugLog(
            "[ColorPicker DEBUG] achromatic value, preserving current hue",
          );
        }
        setSaturation(parsedSaturation);
        setLightness(parsedLightness);
        setAlpha((color.alpha() ?? 1) * 100);
      } else {
        debugLog(
          "[ColorPicker DEBUG] incoming value prop failed to parse:",
          value,
        );
      }
    }
  }, [value]);

  const handleColorChange = useCallback(
    (
      newHue: number,
      newSaturation: number,
      newLightness: number,
      newAlpha: number,
    ) => {
      debugLog("[ColorPicker DEBUG] handleColorChange called with:", {
        newHue,
        newSaturation,
        newLightness,
        newAlpha,
        mode,
      });
      setHue(newHue);
      setSaturation(newSaturation);
      setLightness(newLightness);
      setAlpha(newAlpha);

      const color = Color.hsl(newHue, newSaturation, newLightness).alpha(
        newAlpha / 100,
      );

      let output: string;
      switch (mode) {
        case "hex":
          output = color.hexa();
          break;
        case "rgb":
        case "css":
          output = color.rgb().string();
          break;
        case "hsl":
          output = color.hsl().string();
          break;
        default:
          output = color.hex();
      }

      setInputValue(output);
      debugLog("[ColorPicker DEBUG] handleColorChange output string:", output);
      onChange?.(output);
    },
    [mode, onChange],
  );

  const contextValue = useMemo(
    () => ({
      hue,
      saturation,
      lightness,
      alpha,
      mode,
      setHue: (h: number) => handleColorChange(h, saturation, lightness, alpha),
      setSaturation: (s: number) => handleColorChange(hue, s, lightness, alpha),
      setLightness: (l: number) => handleColorChange(hue, saturation, l, alpha),
      setSaturationLightness: (s: number, l: number) =>
        handleColorChange(hue, s, l, alpha),
      setColor: handleColorChange,
      setAlpha: (a: number) => handleColorChange(hue, saturation, lightness, a),
      setMode,
    }),
    [hue, saturation, lightness, alpha, mode, handleColorChange],
  );

  return (
    <ColorPickerContext.Provider value={contextValue}>
      <div
        className={cn("flex size-full flex-col gap-4", className)}
        {...props}
      />
    </ColorPickerContext.Provider>
  );
};

export type ColorPickerSelectionProps = HTMLAttributes<HTMLDivElement>;

// The selection square is an HSV plane: x = HSV saturation, y = 1 - HSV
// value (brightness). The rest of the picker (Format, Preview, parsed
// `value`) works in HSL, so we need real HSV <-> HSL conversions in both
// directions rather than treating the two saturations as interchangeable.

// HSL (0-100 each) -> square position (0-1 each)
const hslToPosition = (saturation: number, lightness: number) => {
  const s = Math.max(0, Math.min(1, saturation / 100));
  const l = Math.max(0, Math.min(1, lightness / 100));

  const v = l + s * Math.min(l, 1 - l);
  const sv = v === 0 ? 0 : 2 * (1 - l / v);

  return {
    x: Math.max(0, Math.min(1, sv)),
    y: Math.max(0, Math.min(1, 1 - v)),
  };
};

// square position (0-1 each) -> HSL (0-100 each)
const positionToHsl = (x: number, y: number) => {
  const sv = Math.max(0, Math.min(1, x));
  const v = 1 - Math.max(0, Math.min(1, y));

  const l = v * (1 - sv / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);

  return { saturation: sl * 100, lightness: l * 100 };
};

export const ColorPickerSelection = memo(
  ({ className, ...props }: ColorPickerSelectionProps) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [positionX, setPositionX] = useState(0);
    const [positionY, setPositionY] = useState(0);
    const { hue, saturation, lightness, setSaturationLightness } =
      useColorPicker();

    // Keep the pointer position in sync with saturation/lightness whenever
    // they change from outside a drag (e.g. an incoming `value` prop, or
    // programmatic updates), so the swatch doesn't reset to the top-left.
    useEffect(() => {
      if (isDragging) {
        debugLog("[ColorPickerSelection DEBUG] skip sync, isDragging=true");
        return;
      }
      const { x, y } = hslToPosition(saturation, lightness);
      debugLog("[ColorPickerSelection DEBUG] sync from context ->", {
        inputSaturation: saturation,
        inputLightness: lightness,
        computedX: x,
        computedY: y,
      });
      setPositionX(x);
      setPositionY(y);
    }, [saturation, lightness, isDragging]);

    const backgroundGradient = useMemo(() => {
      return `linear-gradient(0deg, rgba(0,0,0,1), rgba(0,0,0,0)),
            linear-gradient(90deg, rgba(255,255,255,1), rgba(255,255,255,0)),
            hsl(${hue}, 100%, 50%)`;
    }, [hue]);

    const handlePointerMove = useCallback(
      (event: any) => {
        event.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = Math.max(
          0,
          Math.min(1, (event.clientX - rect.left) / rect.width),
        );
        const y = Math.max(
          0,
          Math.min(1, (event.clientY - rect.top) / rect.height),
        );
        setPositionX(x);
        setPositionY(y);

        // (x, y) are HSV coordinates on the square; convert to real HSL
        // before storing. Set both atomically - calling setSaturation and
        // setLightness separately here causes a stale-closure race where
        // each call overwrites the other's update to the sibling field.
        const { saturation, lightness } = positionToHsl(x, y);
        debugLog("[ColorPickerSelection DEBUG] drag ->", {
          x,
          y,
          computedSaturation: saturation,
          computedLightness: lightness,
        });
        setSaturationLightness(saturation, lightness);
        setIsDragging(true);
      },
      [isDragging, setSaturationLightness],
    );

    useEffect(() => {
      const handlePointerUp = () => setIsDragging(false);

      if (isDragging) {
        window.addEventListener("pointermove", handlePointerMove);
        window.addEventListener("pointerup", handlePointerUp);
      }

      return () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
      };
    }, [isDragging, handlePointerMove]);

    return (
      <div
        className={cn("relative size-full cursor-crosshair rounded", className)}
        ref={containerRef}
        onPointerDown={handlePointerMove}
        style={{
          background: backgroundGradient,
        }}
        {...props}
      >
        <div
          className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute h-4 w-4 rounded-full border-2 border-white"
          style={{
            left: `${positionX * 100}%`,
            top: `${positionY * 100}%`,
            boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
          }}
        />
      </div>
    );
  },
);

ColorPickerSelection.displayName = "ColorPickerSelection";

export type ColorPickerHueProps = ComponentProps<typeof Slider.Root>;

export const ColorPickerHue = ({
  className,
  ...props
}: ColorPickerHueProps) => {
  const { hue, setHue } = useColorPicker();

  return (
    <Slider.Root
      className={cn("relative flex h-4 w-full touch-none", className)}
      max={360}
      onValueChange={([hue]) => setHue(hue!)}
      step={1}
      value={[hue]}
      {...props}
    >
      <Slider.Track className="relative my-0.5 h-3 w-full grow rounded-full bg-[linear-gradient(90deg,#FF0000,#FFFF00,#00FF00,#00FFFF,#0000FF,#FF00FF,#FF0000)]">
        <Slider.Range className="absolute h-full" />
      </Slider.Track>
      <Slider.Thumb className="block h-4 w-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
    </Slider.Root>
  );
};

export type ColorPickerAlphaProps = ComponentProps<typeof Slider.Root>;

export const ColorPickerAlpha = ({
  className,
  ...props
}: ColorPickerAlphaProps) => {
  const { alpha, setAlpha } = useColorPicker();

  return (
    <Slider.Root
      className={cn("relative flex h-4 w-full touch-none", className)}
      max={100}
      onValueChange={([alpha]) => setAlpha(alpha!)}
      step={1}
      value={[alpha]}
      {...props}
    >
      <Slider.Track
        className="relative my-0.5 h-3 w-full grow rounded-full"
        style={{
          background:
            'url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAMUlEQVQ4T2NkYGAQYcAP3uCTZhw1gGGYhAGBZIA/nYDCgBDAm9BGDWAAJyRCgLaBCAAgXwixzAS0pgAAAABJRU5ErkJggg==") left center',
        }}
      >
        <div className="absolute inset-0 rounded-full bg-gradient-to-r from-transparent to-black/50" />
        <Slider.Range className="absolute h-full rounded-full bg-transparent" />
      </Slider.Track>
      <Slider.Thumb className="block h-4 w-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
    </Slider.Root>
  );
};

export type ColorPickerEyeDropperProps = ComponentProps<typeof Button>;

export const ColorPickerEyeDropper = ({
  className,
  ...props
}: ColorPickerEyeDropperProps) => {
  const { setColor } = useColorPicker();

  const handleEyeDropper = async () => {
    try {
      // @ts-expect-error - EyeDropper API is experimental
      const eyeDropper = new EyeDropper();
      const result = await eyeDropper.open();
      const color = Color(result.sRGBHex);
      const [h, s, l] = color.hsl().array();

      // Set all four channels in a single call - setting them one at a
      // time would race, with each call's stale closure overwriting the
      // previous call's update to the other channels.
      setColor(h!, s!, l!, 100);
    } catch (error) {
      console.error("EyeDropper failed:", error);
    }
  };

  return (
    <Button
      className={cn("shrink-0 text-muted-foreground", className)}
      onClick={handleEyeDropper}
      size="icon"
      variant="outline"
      type="button"
      {...props}
    >
      <PipetteIcon size={16} />
    </Button>
  );
};

export type ColorPickerOutputProps = ComponentProps<typeof SelectTrigger>;

const formats = ["hex", "rgb", "css", "hsl"];

export const ColorPickerOutput = ({
  className,
  ...props
}: ColorPickerOutputProps) => {
  const { mode, setMode } = useColorPicker();

  return (
    <Select onValueChange={setMode} value={mode}>
      <SelectTrigger className="h-8 w-20 shrink-0 text-xs" {...props}>
        <SelectValue placeholder="Mode" />
      </SelectTrigger>
      <SelectContent>
        {formats.map((format) => (
          <SelectItem className="text-xs" key={format} value={format}>
            {format.toUpperCase()}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

type PercentageInputProps = ComponentProps<typeof Input>;

const PercentageInput = ({ className, ...props }: PercentageInputProps) => {
  return (
    <div className="relative">
      <Input
        readOnly
        type="text"
        {...props}
        className={cn(
          "h-8 w-13 rounded-l-none bg-secondary px-2 text-xs shadow-none",
          className,
        )}
      />
      <span className="-translate-y-1/2 absolute top-1/2 right-2 text-muted-foreground text-xs">
        %
      </span>
    </div>
  );
};

export type ColorPickerFormatProps = HTMLAttributes<HTMLDivElement>;

export const ColorPickerFormat = ({
  className,
  ...props
}: ColorPickerFormatProps) => {
  const { hue, saturation, lightness, alpha, mode } = useColorPicker();
  const color = Color.hsl(hue, saturation, lightness, alpha / 100);

  if (mode === "hex") {
    const hex = color.hex();

    return (
      <div
        className={cn(
          "-space-x-px relative flex w-full items-center rounded-md shadow-sm",
          className,
        )}
        {...props}
      >
        <Input
          className="h-8 rounded-r-none px-2 text-xs shadow-none"
          readOnly
          type="text"
          value={hex}
        />
        <PercentageInput value={alpha} />
      </div>
    );
  }

  if (mode === "rgb") {
    const rgb = color
      .rgb()
      .array()
      .map((value) => Math.round(value));

    return (
      <div
        className={cn(
          "-space-x-px flex items-center rounded-md shadow-sm",
          className,
        )}
        {...props}
      >
        {rgb.map((value, index) => (
          <Input
            className={cn(
              "h-8 rounded-r-none px-2 text-xs shadow-none",
              index && "rounded-l-none",
              className,
            )}
            key={index}
            readOnly
            type="text"
            value={value}
          />
        ))}
        <PercentageInput value={alpha} />
      </div>
    );
  }

  if (mode === "css") {
    const rgb = color
      .rgb()
      .array()
      .map((value) => Math.round(value));

    return (
      <div className={cn("w-full rounded-md shadow-sm", className)} {...props}>
        <Input
          className="h-8 w-full px-2 text-xs shadow-none"
          readOnly
          type="text"
          value={`rgba(${rgb.join(", ")}, ${alpha}%)`}
          {...props}
        />
      </div>
    );
  }

  if (mode === "hsl") {
    const hsl = color
      .hsl()
      .array()
      .map((value) => Math.round(value));

    return (
      <div
        className={cn(
          "-space-x-px flex items-center rounded-md shadow-sm",
          className,
        )}
        {...props}
      >
        {hsl.map((value, index) => (
          <Input
            className={cn(
              "h-8 rounded-r-none px-2 text-xs shadow-none",
              index && "rounded-l-none",
              className,
            )}
            key={index}
            readOnly
            type="text"
            value={value}
          />
        ))}
        <PercentageInput value={alpha} />
      </div>
    );
  }

  return null;
};

export const ColorPickerPreview: FC<React.HTMLAttributes<HTMLDivElement>> = (
  props,
) => {
  const { hue, saturation, lightness, alpha } = useColorPicker();

  const hex = useMemo(() => {
    const color = Color.hsl(hue, saturation, lightness).alpha(alpha / 100);
    const rgba = color.rgb();
    return rgba.hexa();
  }, [hue, saturation, lightness, alpha]);

  return (
    <div
      {...props}
      className={cn("h-4 w-4 rounded-sm", props.className)}
      style={{
        backgroundColor: hex,
        ...props.style,
      }}
    />
  );
};

export const ColorPickerValue: FC<React.HTMLAttributes<HTMLDivElement>> = (
  props,
) => {
  const { hue, saturation, lightness, alpha } = useColorPicker();

  const hex = useMemo(() => {
    const color = Color.hsl(hue, saturation, lightness).alpha(alpha / 100);
    const rgba = color.rgb();
    return rgba.hex();
  }, [hue, saturation, lightness, alpha]);

  return <div {...props}>{hex}</div>;
};
