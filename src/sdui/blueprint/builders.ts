/** Builders for Blueprint 0.7.0 payloads. Every node takes its stable `id` first; colours are @roles. */
import type {
    ApiCallAction,
    BlueprintAction,
    BlueprintComponent,
    BlueprintScreen,
    BoxComponent,
    CardComponent,
    ColumnComponent,
    GradientComponent,
    IconButtonComponent,
    IconComponent,
    ImageComponent,
    ListComponent,
    NavigateAction,
    RowComponent,
    SpacerComponent,
    TextComponent,
    TopBarComponent,
} from './types';

type Props<T> = Partial<Omit<T, "type" | "id">>;

/** `{ type, id, ...props }` without the props that are undefined. */
function node<T extends { type: string }>(type: T["type"], id: string, props: object = {}): T {
    const defined = Object.entries(props).filter(([, value]) => value !== undefined);
    return { type, id, ...Object.fromEntries(defined) } as unknown as T;
}

export function text(id: string, content: string, props: Props<TextComponent> = {}): TextComponent {
    return node("text", id, { text: content, ...props });
}

export function image(id: string, url: string | null, props: Props<ImageComponent> = {}): ImageComponent {
    return node("image", id, { url, ...props });
}

export function column(id: string, children: BlueprintComponent[], props: Props<ColumnComponent> = {}): ColumnComponent {
    return node("column", id, { children, ...props });
}

export function row(id: string, children: BlueprintComponent[], props: Props<RowComponent> = {}): RowComponent {
    return node("row", id, { children, ...props });
}

export function box(id: string, children: BlueprintComponent[], props: Props<BoxComponent> = {}): BoxComponent {
    return node("box", id, { children, ...props });
}

export function card(
    id: string,
    action: BlueprintAction | undefined,
    children: BlueprintComponent[],
    props: Props<CardComponent> = {},
): CardComponent {
    return node("card", id, { action, children, ...props });
}

export function list(id: string, children: BlueprintComponent[], props: Props<ListComponent> = {}): ListComponent {
    return node("list", id, { children, ...props });
}

export function spacer(id: string, size?: number, props: Props<SpacerComponent> = {}): SpacerComponent {
    return node("spacer", id, { size, ...props });
}

export function icon(id: string, name: string, props: Props<IconComponent> = {}): IconComponent {
    return node("icon", id, { icon: name, ...props });
}

export function iconButton(
    id: string,
    name: string,
    contentDescription: string,
    action?: BlueprintAction,
    props: Props<IconButtonComponent> = {},
): IconButtonComponent {
    return node("icon_button", id, { icon: name, content_description: contentDescription, action, ...props });
}

export function topBar(id: string, props: Props<TopBarComponent> = {}): TopBarComponent {
    return node("top_bar", id, props);
}

export function gradient(id: string, props: Props<GradientComponent> = {}): GradientComponent {
    return node("gradient", id, props);
}

export function navigate(destination: string, params?: Record<string, string>): NavigateAction {
    return { type: "navigate", destination, ...(params && { params }) };
}

export function apiCall(method: ApiCallAction["method"], endpoint: string, body?: Record<string, unknown>): ApiCallAction {
    return { type: "api_call", method, endpoint, ...(body && { body }) };
}

/** A v2 screen: `version` 2 and no `schema_version`. */
export function screen(screenId: string, body: BlueprintComponent, top?: TopBarComponent): BlueprintScreen {
    return { screen_id: screenId, version: 2, ...(top && { top_bar: top }), body };
}
