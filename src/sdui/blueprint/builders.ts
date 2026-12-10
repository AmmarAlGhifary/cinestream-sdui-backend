/** Builders for Blueprint 0.7.0 payloads. Every node takes its stable `id` first; colours are @roles. */
import type {
    ApiCallAction,
    BlueprintAction,
    BlueprintComponent,
    BlueprintScreen,
    BoxComponent,
    ButtonComponent,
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

/*
 * `A` is the type of a host app's own actions (CineStream's share), which the
 * builders that hold actions or children carry through; it is `never` otherwise.
 */
type Custom = { type: string };
type Node<A extends Custom> = BlueprintComponent<never, A>;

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

export function column<A extends Custom = never>(
    id: string,
    children: Node<A>[],
    props: Props<ColumnComponent<never, A>> = {},
): ColumnComponent<never, A> {
    return node("column", id, { children, ...props });
}

export function row<A extends Custom = never>(
    id: string,
    children: Node<A>[],
    props: Props<RowComponent<never, A>> = {},
): RowComponent<never, A> {
    return node("row", id, { children, ...props });
}

export function box<A extends Custom = never>(
    id: string,
    children: Node<A>[],
    props: Props<BoxComponent<never, A>> = {},
): BoxComponent<never, A> {
    return node("box", id, { children, ...props });
}

export function card<A extends Custom = never>(
    id: string,
    action: BlueprintAction<NoInfer<A>> | undefined,
    children: Node<A>[],
    props: Props<CardComponent<never, A>> = {},
): CardComponent<never, A> {
    return node("card", id, { action, children, ...props });
}

export function list<A extends Custom = never>(
    id: string,
    children: Node<A>[],
    props: Props<ListComponent<never, A>> = {},
): ListComponent<never, A> {
    return node("list", id, { children, ...props });
}

export function spacer(id: string, size?: number, props: Props<SpacerComponent> = {}): SpacerComponent {
    return node("spacer", id, { size, ...props });
}

export function icon(id: string, name: string, props: Props<IconComponent> = {}): IconComponent {
    return node("icon", id, { icon: name, ...props });
}

export function button<A extends Custom = never>(
    id: string,
    label: string,
    action?: BlueprintAction<NoInfer<A>>,
    props: Props<ButtonComponent<A>> = {},
): ButtonComponent<A> {
    return node("button", id, { text: label, action, ...props });
}

export function iconButton<A extends Custom = never>(
    id: string,
    name: string,
    contentDescription: string,
    action?: BlueprintAction<NoInfer<A>>,
    props: Props<IconButtonComponent<A>> = {},
): IconButtonComponent<A> {
    return node("icon_button", id, { icon: name, content_description: contentDescription, action, ...props });
}

export function topBar<A extends Custom = never>(
    id: string,
    props: Props<TopBarComponent<never, A>> = {},
): TopBarComponent<never, A> {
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
export function screen<A extends Custom = never>(
    screenId: string,
    body: Node<A>,
    top?: TopBarComponent<never, A>,
): BlueprintScreen<never, A> {
    return { screen_id: screenId, version: 2, ...(top && { top_bar: top }), body };
}
