// Source: github.com/AmmarAlGhifary/blueprint release v0.7.0, asset blueprint-0.7.0.d.ts (unchanged).
/**
 * TypeScript types for the payload a server sends to Blueprint, an Android library that renders
 * server-driven JSON as native Jetpack Compose. Same contract as blueprint.schema.json; see README.md.
 *
 * Blueprint is tolerant at runtime: it ignores unknown fields and shows a placeholder for a component
 * or action 'type' it does not know, so one new server component never breaks a screen. These types
 * are stricter on purpose, so the compiler catches a typo or a missing required field before it ships.
 *
 * The stock components and the 'navigate', 'open_url', 'submit', 'set_state' and 'api_call' actions are typed in full. To send a component or action of
 * your own (one the host app registered), pass its interface as a type argument:
 *
 *     interface ScheduleCard { type: "schedule_card"; title: string; time: string }
 *     const screen: BlueprintScreen<ScheduleCard> = {
 *       body: { type: "column", children: [{ type: "schedule_card", title: "Standup", time: "09:30" }] },
 *     };
 */

/** A Material 3 colour role. Needs a resolver in the app; without one it is skipped. */
export type BlueprintColorRole =
  | "@primary"
  | "@on_primary"
  | "@primary_container"
  | "@on_primary_container"
  | "@inverse_primary"
  | "@secondary"
  | "@on_secondary"
  | "@secondary_container"
  | "@on_secondary_container"
  | "@tertiary"
  | "@on_tertiary"
  | "@tertiary_container"
  | "@on_tertiary_container"
  | "@background"
  | "@on_background"
  | "@surface"
  | "@on_surface"
  | "@surface_variant"
  | "@on_surface_variant"
  | "@surface_tint"
  | "@inverse_surface"
  | "@inverse_on_surface"
  | "@error"
  | "@on_error"
  | "@error_container"
  | "@on_error_container"
  | "@outline"
  | "@outline_variant"
  | "@scrim"
  | "@surface_bright"
  | "@surface_dim"
  | "@surface_container"
  | "@surface_container_high"
  | "@surface_container_highest"
  | "@surface_container_low"
  | "@surface_container_lowest";

/** `#RGB`, `#RRGGBB`, `#AARRGGBB` or a theme role. Anything else is skipped when drawing. */
export type BlueprintColor = BlueprintColorRole | (string & {});

/** Spacing in dp. A specific side wins over `horizontal`/`vertical`, which win over `all`. */
export interface BlueprintPadding {
  all?: number;
  horizontal?: number;
  vertical?: number;
  start?: number;
  top?: number;
  end?: number;
  bottom?: number;
}

/** A width or height. `fill` and `wrap` take no value; `exact` needs `value` in dp. */
export type BlueprintSize =
  | { type: "fill" | "wrap" }
  | { type: "exact"; value: number };

/**
 * Where a child sits in its parent: column `start|center|end`, row `top|center|bottom`, box
 * `top_start|top_center|top_end|center_start|center|center_end|bottom_start|bottom_center|bottom_end`.
 */
export type BlueprintAlignment =
  | "start" | "center" | "end" | "top" | "bottom"
  | "top_start" | "top_center" | "top_end"
  | "center_start" | "center_end"
  | "bottom_start" | "bottom_center" | "bottom_end";

/**
 * Box model applied by the renderer before a component draws. Every field is optional. Dp values are
 * integers: a negative one is clamped to 0 and one above 16384 to 16384.
 */
export interface BlueprintModifier {
  margin?: BlueprintPadding;
  padding?: BlueprintPadding;
  width?: BlueprintSize;
  height?: BlueprintSize;
  alignment?: BlueprintAlignment;
  /** Share of the parent row or column; honoured only when greater than 0. */
  weight?: number;
  /** Shadow elevation in dp. */
  elevation?: number;
  background_color?: BlueprintColor;
  /** Corner radius in dp. */
  corner_radius?: number;
  /** Border width in dp; drawn only together with `border_color`. */
  border_width?: number;
  border_color?: BlueprintColor;
  /** Read by `text` and `button`. */
  text_color?: BlueprintColor;
  /** Font size in sp. Read by `text` and `button`. */
  font_size?: number;
  /** 100 to 900, clamped. Read by `text` and `button`. */
  font_weight?: number;
}

/** Asks the host to go somewhere. Blueprint never interprets `destination`; the host's `onAction` does. */
export interface NavigateAction {
  type: "navigate";
  destination: string;
  /** String arguments for `destination`. Values must be strings. */
  params?: { [key: string]: string };
}

/**
 * Asks the host to open `url`. Needs `blueprint-actions` in the app; Blueprint never opens it, the host's
 * action handler does.
 */
export interface OpenUrlAction {
  type: "open_url";
  url: string;
}

/** Asks the host to send `params` to `target`. Needs `blueprint-actions`; Blueprint never sends anything. */
export interface SubmitAction {
  type: "submit";
  target: string;
  /** String arguments for `target`. Values must be strings. */
  params?: { [key: string]: string };
}

/**
 * Stores `value` under `key` in the app, or removes the key when `value` is null, unless the host's action
 * handler takes it. Needs `blueprint-actions`. Only the app's own components read this state.
 */
export interface SetStateAction {
  type: "set_state";
  key: string;
  /** Required. `null` removes the key. */
  value: string | number | boolean | null;
}

/**
 * Asks the app to call `endpoint` on its own server. Needs `blueprint-actions`. A 2xx answer may be a
 * `BlueprintPatchResponse`.
 */
export interface ApiCallAction {
  type: "api_call";
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Relative to the app's base URL: no scheme, leading `/`, `//`, `..`, `@`, `#`, backslash, spaces or `%25`. */
  endpoint: string;
  /** Sent as it is. */
  body?: { [key: string]: unknown };
}

/** At most 50 entries and 1 MiB (UTF-8). Other keys are ignored. */
export interface BlueprintPatchResponse<C extends CustomComponent = never, A extends { type: string } = never> {
  /** `node` has the same `id` and `type` as the node it replaces. */
  patch?: { id: string; node: BlueprintComponent<C, A> }[];
}

/** The built-in actions, plus any action of your own: `BlueprintAction<{ type: "share"; text: string }>`. */
export type BlueprintAction<A extends { type: string } = never> =
  | NavigateAction
  | OpenUrlAction
  | SubmitAction
  | SetStateAction
  | ApiCallAction
  | A;

interface ComponentBase {
  /** Optional name of the node, unique per screen. */
  id?: string;
  modifier?: BlueprintModifier;
}

/** A run of text. */
export interface TextComponent extends ComponentBase {
  type: "text";
  text: string;
  /** Typography role. Unknown falls back to `body`. */
  style?: "display" | "headline" | "title" | "body" | "label";
  /** Truncates with an ellipsis. Values below 1 are treated as 1. */
  max_lines?: number;
  align?: "start" | "center" | "end";
}

/** A remote image. */
export interface ImageComponent extends ComponentBase {
  type: "image";
  /** Null, blank or absent shows the fallback. */
  url?: string | null;
  /** Omit for a decorative image. */
  content_description?: string;
  /** Unknown falls back to `fit`. */
  scale?: "fit" | "crop" | "fill";
  /** Width over height; ignored outside 0.1 to 10. */
  aspect_ratio?: number;
  /** Unknown falls back to `rectangle`. Round corners with `modifier.corner_radius`. */
  shape?: "rectangle" | "circle";
  fallback?: ImageFallback;
  placeholder_color?: BlueprintColor;
}

/** What an image shows without a picture: `text`, or else the icon, on `color`. */
export interface ImageFallback {
  color?: BlueprintColor;
  text?: string;
  icon?: string;
}

/** Disabled when `action` is absent. */
export interface ButtonComponent<A extends { type: string } = never> extends ComponentBase {
  type: "button";
  text: string;
  action?: BlueprintAction<A>;
  /** Unknown falls back to `filled`. */
  variant?: "filled" | "outlined" | "text";
}

/** A container that fires its action when tapped. */
export interface CardComponent<C extends CustomComponent = never, A extends { type: string } = never>
  extends ComponentBase {
  type: "card";
  children?: BlueprintComponent<C, A>[];
  action?: BlueprintAction<A>;
}

export type Arrangement = "start" | "center" | "end" | "space_between" | "space_around" | "space_evenly";

/** A vertical stack. */
export interface ColumnComponent<C extends CustomComponent = never, A extends { type: string } = never>
  extends ComponentBase {
  type: "column";
  children?: BlueprintComponent<C, A>[];
  /** Unknown falls back to `start`. */
  arrangement?: Arrangement;
  /** Scrolls vertically when true. Default false. */
  scrollable?: boolean;
}

/** A horizontal stack. */
export interface RowComponent<C extends CustomComponent = never, A extends { type: string } = never>
  extends ComponentBase {
  type: "row";
  children?: BlueprintComponent<C, A>[];
  /** Unknown falls back to `start`. */
  arrangement?: Arrangement;
}

/** Overlapping children, placed by each child's `modifier.alignment`. */
export interface BoxComponent<C extends CustomComponent = never, A extends { type: string } = never>
  extends ComponentBase {
  type: "box";
  children?: BlueprintComponent<C, A>[];
}

/**
 * A lazy list. With no bounded room on its scroll axis (inside a scrollable column, or inside another
 * list's item) it renders as a plain stack.
 */
export interface ListComponent<C extends CustomComponent = never, A extends { type: string } = never>
  extends ComponentBase {
  type: "list";
  children?: BlueprintComponent<C, A>[];
  /** Unknown falls back to `vertical`. */
  orientation?: "vertical" | "horizontal";
  /** Gap between items in dp. */
  spacing?: number;
  /** Room around the items that scrolls with them. */
  content_padding?: BlueprintPadding;
}

/** Empty space. */
export interface SpacerComponent extends ComponentBase {
  type: "spacer";
  /** dp. Default 8. A string such as `"medium"` is not accepted. */
  size?: number;
}

/** A hairline. */
export interface DividerComponent extends ComponentBase {
  type: "divider";
  /** dp. Default 1. */
  thickness?: number;
  color?: BlueprintColor;
}

/** An icon by name; the names are listed in docs/components.md. An unknown one draws nothing. */
export interface IconComponent extends ComponentBase {
  type: "icon";
  icon: string;
  /** Omit for a decorative icon. */
  content_description?: string;
  tint?: BlueprintColor;
}

/** A button showing an icon. Disabled when `action` is absent. */
export interface IconButtonComponent<A extends { type: string } = never> extends ComponentBase {
  type: "icon_button";
  icon: string;
  content_description: string;
  action?: BlueprintAction<A>;
  tint?: BlueprintColor;
}

/** An app bar, normally the screen's `top_bar`. */
export interface TopBarComponent<C extends CustomComponent = never, A extends { type: string } = never>
  extends ComponentBase {
  type: "top_bar";
  title?: BlueprintComponent<C, A>;
  navigation_icon?: BlueprintComponent<C, A>;
  actions?: BlueprintComponent<C, A>[];
  /** Of the title. Unknown falls back to `start`. */
  alignment?: "start" | "center";
  background_color?: BlueprintColor;
  content_color?: BlueprintColor;
}

/** A linear gradient; in a `box` it covers the box unless sized. */
export interface GradientComponent extends ComponentBase {
  type: "gradient";
  /** Unknown falls back to `vertical`. */
  direction?: "vertical" | "horizontal";
  /** Fewer than two draw nothing. */
  stops?: GradientStop[];
}

export interface GradientStop {
  /** 0 to 1. */
  offset: number;
  color: BlueprintColor;
  /** 0 to 1, default 1. */
  alpha?: number;
}

/** A button of a dialog. Without an `action` it only closes the dialog. */
export interface DialogButton<A extends { type: string } = never> {
  label: string;
  action?: BlueprintAction<A>;
  /**
   * Seconds the button stays disabled, with a countdown, from when the dialog appears. 0 or less means
   * none; more than 600 counts as 600.
   */
  disabled_seconds?: number;
}

/**
 * A modal alert, shown while the node is in the payload; it takes no space in place. A button with an action
 * dispatches it; if the app tracks actions, the dialog stays open while it runs and after it fails.
 */
export interface DialogComponent<A extends { type: string } = never> extends ComponentBase {
  type: "dialog";
  title?: string;
  message?: string;
  primary: DialogButton<A>;
  secondary?: DialogButton<A>;
  /** Whether a tap outside or a back press closes it. Default true. */
  dismissible?: boolean;
  /** Fired when it is dismissed that way, not when a button closes it. */
  on_dismiss?: BlueprintAction<A>;
}

/** What a component of your own must look like: a `type` string, and optionally a `modifier`. */
export interface CustomComponent {
  /** Optional name of the node, unique per screen. */
  id?: string;
  type: string;
  modifier?: BlueprintModifier;
}

/** One node of the tree: a stock component, or one of your own passed as `C`. */
export type BlueprintComponent<C extends CustomComponent = never, A extends { type: string } = never> =
  | TextComponent
  | ImageComponent
  | ButtonComponent<A>
  | CardComponent<C, A>
  | ColumnComponent<C, A>
  | RowComponent<C, A>
  | BoxComponent<C, A>
  | ListComponent<C, A>
  | SpacerComponent
  | DividerComponent
  | DialogComponent<A>
  | IconComponent
  | IconButtonComponent<A>
  | TopBarComponent<C, A>
  | GradientComponent
  | C;

/**
 * The root of a payload. Blueprint draws no scaffold, and any root key not listed here (a
 * `bottom_bar`, a `type: "screen"`) is ignored; the host app can read it itself.
 */
export interface BlueprintScreen<C extends CustomComponent = never, A extends { type: string } = never> {
  /** Kept as sent; Blueprint does not act on it. */
  screen_id?: string;
  /** The payload version the server declares. Kept as sent; Blueprint does not act on it. */
  version?: number;
  /** Major version of this schema the screen was written for. Absent means 1. */
  schema_version?: 1;
  /** Drawn above `body` and outside its scrolling. Normally a `top_bar` component. */
  top_bar?: BlueprintComponent<C, A>;
  body: BlueprintComponent<C, A>;
}
