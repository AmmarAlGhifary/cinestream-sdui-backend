/** The `id` of every node in a payload, at any depth, repeats included. */
export function nodeIds(value: unknown, found: string[] = []): string[] {
    if (Array.isArray(value)) {
        value.forEach((child) => nodeIds(child, found));
    } else if (value && typeof value === 'object') {
        const { type, id } = value as { type?: unknown; id?: unknown };
        if (typeof type === 'string' && typeof id === 'string') {
            found.push(id);
        }
        Object.values(value).forEach((child) => nodeIds(child, found));
    }
    return found;
}
